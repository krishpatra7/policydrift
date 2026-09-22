import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.execution import ExecuteTestsRequest, ExecuteTestsResponse
from app.models.policy import PolicyDiffRequest, PolicyDiffResponse
from app.models.regression import ClassifyRegressionsRequest, ClassifyRegressionsResponse
from app.models.run import RunCreateRequest, RunCreateResponse, RunDetail, RunSummary
from app.models.test_case import TestCaseGenerationRequest, TestCaseGenerationResponse
from app.services.policy_diff import PolicyDiffService, get_policy_diff_service
from app.services.regression_classification import (
    RegressionClassificationService,
    get_regression_classification_service,
)
from app.services.run_service import RunService, run_to_detail, run_to_regression_summary, run_to_summary
from app.services.test_case_generation import (
    TestCaseGenerationService,
    get_test_case_generation_service,
)
from app.services.test_execution import TestExecutionService, get_test_execution_service

router = APIRouter()


def settings_dep() -> Settings:
    return get_settings()


def policy_diff_service_dep(
    settings: Annotated[Settings, Depends(settings_dep)],
) -> PolicyDiffService:
    return get_policy_diff_service(settings)


def generate_test_cases_service_dep(
    settings: Annotated[Settings, Depends(settings_dep)],
) -> TestCaseGenerationService:
    return get_test_case_generation_service(settings)


def execute_tests_service_dep(
    settings: Annotated[Settings, Depends(settings_dep)],
) -> TestExecutionService:
    return get_test_execution_service(settings)


def regression_classification_service_dep() -> RegressionClassificationService:
    return get_regression_classification_service()


def run_service_dep(db: Annotated[Session, Depends(get_db)]) -> RunService:
    return RunService(db)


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


@router.post("/api/test-cases", response_model=TestCaseGenerationResponse)
def generate_test_cases(
    payload: TestCaseGenerationRequest,
    service: Annotated[TestCaseGenerationService, Depends(generate_test_cases_service_dep)],
) -> TestCaseGenerationResponse:
    test_cases = service.generate(payload.old_policy, payload.new_policy)
    return TestCaseGenerationResponse(test_cases=test_cases)


@router.post("/api/execute-tests", response_model=ExecuteTestsResponse)
def execute_tests(
    payload: ExecuteTestsRequest,
    service: Annotated[TestExecutionService, Depends(execute_tests_service_dep)],
) -> ExecuteTestsResponse:
    executions = service.execute(payload.old_policy, payload.new_policy, payload.test_cases)
    return ExecuteTestsResponse(executions=executions)


@router.post("/api/classify-regressions", response_model=ClassifyRegressionsResponse)
def classify_regressions(
    payload: ClassifyRegressionsRequest,
    service: Annotated[
        RegressionClassificationService, Depends(regression_classification_service_dep)
    ],
) -> ClassifyRegressionsResponse:
    return service.classify(payload.test_cases, payload.executions)


@router.post("/api/runs", response_model=RunCreateResponse, status_code=201)
def create_run(
    payload: RunCreateRequest,
    service: Annotated[RunService, Depends(run_service_dep)],
) -> RunCreateResponse:
    run = service.create_run(payload)
    return RunCreateResponse(
        id=run.id,
        created_at=run.created_at,
        status=run.status,
        summary=run_to_regression_summary(run),
    )


@router.get("/api/runs", response_model=list[RunSummary])
def list_runs(service: Annotated[RunService, Depends(run_service_dep)]) -> list[RunSummary]:
    return [run_to_summary(run) for run in service.list_runs()]


@router.get("/api/runs/{run_id}", response_model=RunDetail)
def get_run(run_id: uuid.UUID, service: Annotated[RunService, Depends(run_service_dep)]) -> RunDetail:
    run = service.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")
    return run_to_detail(run)


@router.delete("/api/runs/{run_id}", status_code=204, response_class=Response)
def delete_run(run_id: uuid.UUID, service: Annotated[RunService, Depends(run_service_dep)]) -> Response:
    deleted = service.delete_run(run_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")
    return Response(status_code=204)
