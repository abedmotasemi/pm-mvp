"""Request and response models, including the rules a valid board must follow."""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

from backend.app.board_content import COLUMN_IDS


def _text(max_length: int, min_length: int = 1) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


# Usernames are stored in lower case, so "Ann" and "ann" are the same account.
Username = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[A-Za-z0-9._-]{3,30}$"),
]
Password = Annotated[str, Field(min_length=8, max_length=128)]
DisplayName = Annotated[str, _text(60)]
BoardName = Annotated[str, _text(100)]
BoardDescription = Annotated[str, _text(500, min_length=0)]
Label = Annotated[str, _text(30)]


class LoginRequest(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True)]
    password: Annotated[str, Field(max_length=128)]


class RegisterRequest(BaseModel):
    username: Username
    password: Password
    display_name: Annotated[str, _text(60, min_length=0)] = ""


class UserCreateRequest(RegisterRequest):
    is_admin: bool = False


class UserUpdateRequest(BaseModel):
    display_name: DisplayName | None = None
    is_admin: bool | None = None
    is_active: bool | None = None
    password: Password | None = None


class AccountUpdateRequest(BaseModel):
    display_name: DisplayName


class PasswordChangeRequest(BaseModel):
    current_password: Annotated[str, Field(max_length=128)]
    new_password: Password


class ChecklistItem(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    text: str = Field(min_length=1, max_length=200)
    done: bool = False


class CardPayload(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    details: str = Field(max_length=5000)
    priority: Literal["none", "low", "medium", "high"] = "none"
    due_date: date | None = None
    labels: list[Label] = Field(default_factory=list, max_length=10)
    assignee: str | None = None
    checklist: list[ChecklistItem] = Field(default_factory=list, max_length=50)


class ColumnPayload(BaseModel):
    id: str
    title: str = Field(min_length=1, max_length=100)
    cardIds: list[str]


class BoardPayload(BaseModel):
    columns: list[ColumnPayload]
    cards: dict[str, CardPayload]

    @model_validator(mode="after")
    def validate_references(self) -> "BoardPayload":
        for key, card in self.cards.items():
            if card.id != key:
                raise ValueError(f"Card key {key} must match card.id")

        if [column.id for column in self.columns] != COLUMN_IDS:
            raise ValueError("Board must contain exactly the fixed columns, in order")

        placed_ids = [card_id for column in self.columns for card_id in column.cardIds]
        if sorted(placed_ids) != sorted(self.cards):
            raise ValueError("Every card must be in exactly one column")

        return self


class BoardContentUpdateRequest(BoardPayload):
    version: int


class BoardCreateRequest(BaseModel):
    name: BoardName
    description: BoardDescription = ""


class BoardSettingsRequest(BaseModel):
    name: BoardName | None = None
    description: BoardDescription | None = None
    is_archived: bool | None = None


class MemberRequest(BaseModel):
    role: Literal["editor", "viewer"]


class OwnerRequest(BaseModel):
    username: str


class CommentRequest(BaseModel):
    body: Annotated[str, _text(2000)]


class ChatHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class CardFields(BaseModel):
    """Card fields the AI can set. None means it did not set the field."""

    title: str | None = None
    details: str | None = None
    priority: str | None = None
    due_date: str | None = None
    labels: list[str] | None = None
    assignee: str | None = None


class NewCard(CardFields):
    id: str


class ChatOperationPayload(CardFields):
    type: str
    column_id: str | None = None
    card: NewCard | None = None
    card_id: str | None = None
    target_column_id: str | None = None
    target_index: int | None = None


class BoardChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    history: list[ChatHistoryMessage] = Field(default_factory=list)


class AIReply(BaseModel):
    assistant_message: str
    operations: list[ChatOperationPayload]


class BoardChatResponse(AIReply):
    board: dict
