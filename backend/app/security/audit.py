import uuid
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.core.logging import redact_dict
from app.models.audit import AuditLog


def record_audit_log(
    db: Session,
    *,
    action: str,
    resource_type: str,
    status: str,
    user_id: Optional[uuid.UUID] = None,
    family_id: Optional[uuid.UUID] = None,
    resource_id: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
) -> AuditLog:
    safe_meta = redact_dict(metadata or {})
    entry = AuditLog(
        user_id=user_id,
        family_id=family_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        status=status,
        metadata_json=safe_meta,
        ip_address=ip_address,
    )
    db.add(entry)
    return entry
