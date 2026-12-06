import uuid
from typing import Dict, List, Set, Tuple

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_family_and_membership,
    require_family_admin,
)
from app.database.session import get_db
from app.models.family import FamilyGroup, FamilyMember, TrustedContact
from app.models.safe_word import SafeWordCredential
from app.models.user import User
from app.schemas.family import (
    FamilyCreateRequest,
    FamilyDetailResponse,
    FamilyInviteRequest,
    FamilyMemberResponse,
    FamilyResponse,
    TrustedContactCreateRequest,
    TrustedContactResponse,
)
from app.security.audit import record_audit_log
from app.security.tokens import generate_opaque_token, hash_token

router = APIRouter(prefix="/api/families", tags=["Families"])


def _build_family_response(
    db: Session,
    family: FamilyGroup,
    role: str | None = None,
    *,
    has_active_safe_word: bool | None = None,
    member_count: int | None = None,
    trusted_contact_count: int | None = None,
) -> FamilyResponse:
    if has_active_safe_word is None:
        has_active_safe_word = (
            db.query(SafeWordCredential.id)
            .filter(
                SafeWordCredential.family_id == family.id, SafeWordCredential.is_active.is_(True)
            )
            .first()
            is not None
        )
    if member_count is None:
        member_count = (
            db.query(func.count(FamilyMember.id))
            .filter(FamilyMember.family_id == family.id, FamilyMember.status != "revoked")
            .scalar()
            or 0
        )
    if trusted_contact_count is None:
        trusted_contact_count = (
            db.query(func.count(TrustedContact.id))
            .filter(TrustedContact.family_id == family.id)
            .scalar()
            or 0
        )
    return FamilyResponse(
        id=family.id,
        name=family.name,
        description=family.description,
        created_by_id=family.created_by_id,
        require_callback_verification=family.require_callback_verification,
        safe_word_cooldown_seconds=family.safe_word_cooldown_seconds,
        created_at=family.created_at,
        updated_at=family.updated_at,
        current_user_role=role,
        has_active_safe_word=has_active_safe_word,
        member_count=member_count,
        trusted_contact_count=trusted_contact_count,
    )


@router.post("", response_model=FamilyResponse, status_code=status.HTTP_201_CREATED)
def create_family(
    payload: FamilyCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FamilyResponse:
    family = FamilyGroup(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        created_by_id=current_user.id,
        require_callback_verification=payload.require_callback_verification,
    )
    db.add(family)
    db.flush()

    creator_membership = FamilyMember(
        family_id=family.id,
        user_id=current_user.id,
        invited_email=current_user.email,
        display_name=current_user.full_name,
        role="admin",
        status="active",
    )
    db.add(creator_membership)

    record_audit_log(
        db,
        action="family.create",
        resource_type="family_group",
        resource_id=str(family.id),
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(family)
    return _build_family_response(db, family, role="admin")


@router.get("", response_model=List[FamilyResponse])
def list_families(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[FamilyResponse]:
    rows = (
        db.query(FamilyGroup, FamilyMember.role)
        .join(FamilyMember, FamilyMember.family_id == FamilyGroup.id)
        .filter(FamilyMember.user_id == current_user.id, FamilyMember.status == "active")
        .order_by(FamilyGroup.created_at.desc())
        .all()
    )
    if not rows:
        return []

    family_ids = [fam.id for fam, _ in rows]
    active_safe_word_ids: Set[uuid.UUID] = {
        row[0]
        for row in db.query(SafeWordCredential.family_id)
        .filter(
            SafeWordCredential.family_id.in_(family_ids),
            SafeWordCredential.is_active.is_(True),
        )
        .distinct()
        .all()
    }
    member_counts: Dict[uuid.UUID, int] = dict(
        db.query(FamilyMember.family_id, func.count(FamilyMember.id))
        .filter(FamilyMember.family_id.in_(family_ids), FamilyMember.status != "revoked")
        .group_by(FamilyMember.family_id)
        .all()
    )
    contact_counts: Dict[uuid.UUID, int] = dict(
        db.query(TrustedContact.family_id, func.count(TrustedContact.id))
        .filter(TrustedContact.family_id.in_(family_ids))
        .group_by(TrustedContact.family_id)
        .all()
    )

    return [
        _build_family_response(
            db,
            fam,
            role=role,
            has_active_safe_word=fam.id in active_safe_word_ids,
            member_count=member_counts.get(fam.id, 0),
            trusted_contact_count=contact_counts.get(fam.id, 0),
        )
        for fam, role in rows
    ]


@router.get("/{family_id}", response_model=FamilyDetailResponse)
def get_family_detail(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> FamilyDetailResponse:
    family, membership = family_and_member
    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == family.id, FamilyMember.status != "revoked")
        .order_by(FamilyMember.created_at.asc())
        .all()
    )
    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.family_id == family.id)
        .order_by(TrustedContact.created_at.asc())
        .all()
    )
    return FamilyDetailResponse(
        family=_build_family_response(db, family, role=membership.role),
        members=[FamilyMemberResponse.model_validate(m) for m in members],
        trusted_contacts=[TrustedContactResponse.model_validate(c) for c in contacts],
    )


@router.post(
    "/{family_id}/invite", response_model=FamilyMemberResponse, status_code=status.HTTP_201_CREATED
)
def invite_family_member(
    payload: FamilyInviteRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(require_family_admin),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FamilyMemberResponse:
    family, _ = family_and_member
    normalized_email = payload.email.strip().lower()

    existing_member = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == family.id, FamilyMember.invited_email == normalized_email)
        .first()
    )
    if existing_member and existing_member.status != "revoked":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email is already a member or has a pending invitation.",
        )

    target_user = (
        db.query(User).filter(User.email == normalized_email, User.is_active.is_(True)).first()
    )
    raw_invite_token = generate_opaque_token(24)

    if existing_member and existing_member.status == "revoked":
        member = existing_member
        member.role = payload.role
        member.display_name = payload.display_name or (
            target_user.full_name if target_user else None
        )
        member.user_id = target_user.id if target_user else None
        member.status = "active" if target_user else "invited"
        member.invite_token_hash = None if target_user else hash_token(raw_invite_token)
    else:
        member = FamilyMember(
            family_id=family.id,
            user_id=target_user.id if target_user else None,
            invited_email=normalized_email,
            display_name=payload.display_name or (target_user.full_name if target_user else None),
            role=payload.role,
            status="active" if target_user else "invited",
            invite_token_hash=None if target_user else hash_token(raw_invite_token),
        )
        db.add(member)

    record_audit_log(
        db,
        action="family.invite",
        resource_type="family_member",
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        metadata={"invited_email": normalized_email, "role": payload.role},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(member)
    return FamilyMemberResponse.model_validate(member)


@router.get("/{family_id}/members", response_model=List[FamilyMemberResponse])
def list_family_members(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> List[FamilyMemberResponse]:
    family, _ = family_and_member
    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == family.id, FamilyMember.status != "revoked")
        .order_by(FamilyMember.created_at.asc())
        .all()
    )
    return [FamilyMemberResponse.model_validate(m) for m in members]


@router.post(
    "/{family_id}/contacts",
    response_model=TrustedContactResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_trusted_contact(
    payload: TrustedContactCreateRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TrustedContactResponse:
    family, _ = family_and_member
    contact = TrustedContact(
        family_id=family.id,
        created_by_id=current_user.id,
        name=payload.name.strip(),
        relationship_label=payload.relationship_label.strip(),
        phone_number=payload.phone_number.strip(),
        email=payload.email.strip().lower() if payload.email else None,
        verification_channel=payload.verification_channel.strip(),
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(contact)
    db.flush()

    record_audit_log(
        db,
        action="family.trusted_contact.add",
        resource_type="trusted_contact",
        resource_id=str(contact.id),
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(contact)
    return TrustedContactResponse.model_validate(contact)


@router.get("/{family_id}/contacts", response_model=List[TrustedContactResponse])
def list_trusted_contacts(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> List[TrustedContactResponse]:
    family, _ = family_and_member
    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.family_id == family.id)
        .order_by(TrustedContact.created_at.asc())
        .all()
    )
    return [TrustedContactResponse.model_validate(c) for c in contacts]


@router.delete("/{family_id}/contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trusted_contact(
    contact_id: uuid.UUID,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(require_family_admin),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    family, _ = family_and_member
    contact = (
        db.query(TrustedContact)
        .filter(TrustedContact.id == contact_id, TrustedContact.family_id == family.id)
        .first()
    )
    if not contact:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found."
        )
    db.delete(contact)
    record_audit_log(
        db,
        action="family.trusted_contact.delete",
        resource_type="trusted_contact",
        resource_id=str(contact_id),
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
