import uuid
from typing import List, Tuple

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_family_and_membership,
    require_family_admin,
)
from app.database.session import get_db
from app.models.family import FamilyGroup, FamilyMember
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
from app.services.families import (
    create_family_group,
    create_trusted_contact,
    get_family_detail_data,
    invite_member_to_family,
    list_active_members,
    list_family_contacts,
    list_user_families,
    remove_trusted_contact,
)

router = APIRouter(prefix="/api/families", tags=["Families"])


@router.post("", response_model=FamilyResponse, status_code=status.HTTP_201_CREATED)
def create_family(
    payload: FamilyCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FamilyResponse:
    return create_family_group(
        db,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.get("", response_model=List[FamilyResponse])
def list_families(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[FamilyResponse]:
    return list_user_families(db, current_user=current_user)


@router.get("/{family_id}", response_model=FamilyDetailResponse)
def get_family_detail(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> FamilyDetailResponse:
    family, membership = family_and_member
    return get_family_detail_data(db, family=family, membership=membership)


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
    return invite_member_to_family(
        db,
        family=family,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.get("/{family_id}/members", response_model=List[FamilyMemberResponse])
def list_family_members(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> List[FamilyMemberResponse]:
    family, _ = family_and_member
    return list_active_members(db, family_id=family.id)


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
    return create_trusted_contact(
        db,
        family=family,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.get("/{family_id}/contacts", response_model=List[TrustedContactResponse])
def list_trusted_contacts(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> List[TrustedContactResponse]:
    family, _ = family_and_member
    return list_family_contacts(db, family_id=family.id)


@router.delete("/{family_id}/contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trusted_contact(
    contact_id: uuid.UUID,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(require_family_admin),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    family, _ = family_and_member
    remove_trusted_contact(
        db,
        family=family,
        contact_id=contact_id,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )
