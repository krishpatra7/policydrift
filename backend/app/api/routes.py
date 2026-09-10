from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.models.policy import PolicyDiffRequest, PolicyDiffResponse
from app.services.policy_diff import PolicyDiffService, get_policy_diff_service

router = APIRouter()


def settings_dep() -> Settings:
    return get_settings()


def policy_diff_service_dep(
    settings: Annotated[Settings, Depends(settings_dep)],
) -> PolicyDiffService:
    return get_policy_diff_service(settings)


@router.get("/health")
def health(settings: Annotated[Settings, Depends(settings_dep)]) -> dict[str, str]:
    return {"status": "healthy", "service": settings.app_name}


@router.post("/api/policy-diff", response_model=PolicyDiffResponse)
def policy_diff(
    payload: PolicyDiffRequest,
    service: Annotated[PolicyDiffService, Depends(policy_diff_service_dep)],
) -> PolicyDiffResponse:
    changes = service.diff(payload.old_policy, payload.new_policy)
    return PolicyDiffResponse(changes=changes)
