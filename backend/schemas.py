from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

# TrackingItem Schemas
class TrackingItemBase(BaseModel):
    title: str
    description: Optional[str] = None
    status: Optional[str] = "pending"
    priority: Optional[str] = "medium"

class TrackingItemCreate(TrackingItemBase):
    pass

class TrackingItemUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None

class TrackingItemResponse(TrackingItemBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

# User Schemas
class UserBase(BaseModel):
    username: str
    email: str

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

# ActivityLog Schemas
class ActivityLogResponse(BaseModel):
    id: int
    item_id: int
    action: str
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

# Stats Response
class StatsResponse(BaseModel):
    total_items: int
    pending_items: int
    in_progress_items: int
    completed_items: int
    cancelled_items: int
    average_priority: str
