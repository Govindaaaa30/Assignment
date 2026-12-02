from typing import Annotated, List, Literal

from pydantic import BaseModel, ConfigDict, Field

IDEA_LIMIT = 2000
INSTRUCTION_LIMIT = 1000


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class MVPFeature(StrictModel):
    name: str = Field(min_length=1, max_length=100, description="Short feature name")
    description: str = Field(min_length=1, max_length=400, description="One actionable sentence")
    priority: Literal["high", "medium", "low"]


class TechStack(StrictModel):
    frontend: str = Field(min_length=1, max_length=200, description="Suggested frontend")
    backend: str = Field(min_length=1, max_length=200, description="Suggested backend")
    database: str = Field(min_length=1, max_length=200, description="Suggested database, or None")
    ai: str = Field(min_length=1, max_length=200, description="Suggested AI service, or None")


class BlueprintResponse(StrictModel):
    problem_statement: str = Field(min_length=1, max_length=600, description="Problem the MVP solves")
    target_users: List[Annotated[str, Field(min_length=1, max_length=120)]] = Field(
        min_length=1, max_length=5, description="Primary user groups"
    )
    proposed_solution: str = Field(min_length=1, max_length=600, description="Short solution summary")
    mvp_features: List[MVPFeature] = Field(min_length=3, max_length=5)
    tech_stack: TechStack


class GenerateRequest(StrictModel):
    idea: str = Field(min_length=1, max_length=IDEA_LIMIT, description="The product idea")


class RefineRequest(StrictModel):
    blueprint: BlueprintResponse
    instruction: str = Field(
        min_length=1, max_length=INSTRUCTION_LIMIT, description="Requested changes to the blueprint"
    )
