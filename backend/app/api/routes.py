from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.models.execution import ExecuteTestsRequest, ExecuteTestsResponse
from app.models.policy import PolicyDiffRequest, PolicyDiffResponse
from app.models.regression import ClassifyRegressionsRequest, ClassifyRegressionsResponse
from app.models.test_case import TestCaseGenerationRequest, TestCaseGenerationResponse
from app.services.policy_diff import PolicyDiffService, get_policy_diff_service
from app.services.regression_classification import (
    RegressionClassificationService,
    get_regression_classification_service,
)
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
