"""Request and response models, including the rules a valid board must follow."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from backend.app.storage import DEFAULT_BOARD

COLUMN_IDS = [column["id"] for column in DEFAULT_BOARD["columns"]]


class LoginRequest(BaseModel):
    username: str
    password: str


class CardPayload(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    details: str = Field(max_length=5000)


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


class BoardUpdateRequest(BoardPayload):
    version: int


class ChatHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatOperationPayload(BaseModel):
    type: str
    column_id: str | None = None
    card: CardPayload | None = None
    card_id: str | None = None
    target_column_id: str | None = None
    target_index: int | None = None
    title: str | None = None
    details: str | None = None


class BoardChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    history: list[ChatHistoryMessage] = Field(default_factory=list)


class AIReply(BaseModel):
    assistant_message: str
    operations: list[ChatOperationPayload]


class BoardChatResponse(AIReply):
    board: dict
