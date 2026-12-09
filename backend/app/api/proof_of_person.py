from typing import Tuple

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership_or_404
from app.database.session import get_db
from app.models.family import FamilyGroup, FamilyMember
from app.models.user import User
from app.schemas.proof_of_person import (
    ProofCodeMeResponse,
    ProofHistoryListResponse,
    ProofRotateResponse,
    ProofVerifyRequest,
    ProofVerifyResponse,
)
from app.services.proof_of_person import (
    get_member_proof_code,
    list_proof_history,
    rotate_member_proof_secret,
)
from app.services.proof_of_person import (
    verify_member_proof_code as verify_proof_code_service,
)

router = APIRouter(prefix="/api/families/{family_id}/proof", tags=["Proof of Person"])


def _set_no_store_headers(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"


@router.get("/me", response_model=ProofCodeMeResponse)
def get_my_proof_code(
    response: Response,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
) -> ProofCodeMeResponse:
    family, membership = family_and_member
    _set_no_store_headers(response)
    return get_member_proof_code(family=family, membership=membership)


@router.post("/rotate", response_model=ProofRotateResponse)
def rotate_my_proof_secret(
    request: Request,
    response: Response,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProofRotateResponse:
    family, membership = family_and_member
    _set_no_store_headers(response)
    return rotate_member_proof_secret(
        db,
        family=family,
        membership=membership,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.post("/verify", response_model=ProofVerifyResponse)
def verify_member_proof_code(
    payload: ProofVerifyRequest,
    request: Request,
    response: Response,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProofVerifyResponse:
    family, caller_member = family_and_member
    _set_no_store_headers(response)
    return verify_proof_code_service(
        db,
        family=family,
        caller_member=caller_member,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.get("/history", response_model=ProofHistoryListResponse)
def list_proof_verification_history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
) -> ProofHistoryListResponse:
    family, _ = family_and_member
    return list_proof_history(db, family_id=family.id, page=page, page_size=page_size)
