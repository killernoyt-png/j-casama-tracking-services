from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import List
import logging

from backend.database import engine, get_db, Base
from backend.models import TrackingItem, StatusEnum, PriorityEnum
from backend.schemas import (
    TrackingItemCreate,
    TrackingItemUpdate,
    TrackingItemResponse,
    StatsResponse
)

# Create tables
Base.metadata.create_all(bind=engine)

# Initialize FastAPI app
app = FastAPI(
    title="Tracking System API",
    description="API for tracking system with MySQL backend",
    version="1.0.0"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins (configure as needed for production)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============ Health Check ============
@app.get("/health", tags=["Health"])
def health_check():
    """Check if API is running"""
    return {"status": "healthy", "message": "API is running successfully"}

# ============ Items Endpoints ============
@app.get("/api/items", response_model=List[TrackingItemResponse], tags=["Items"])
def get_items(
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    status: str = Query(None),
    priority: str = Query(None),
    db: Session = Depends(get_db)
):
    """Get all tracking items with optional filtering"""
    query = db.query(TrackingItem)
    
    if status:
        query = query.filter(TrackingItem.status == status)
    if priority:
        query = query.filter(TrackingItem.priority == priority)
    
    items = query.order_by(desc(TrackingItem.created_at)).offset(skip).limit(limit).all()
    return items

@app.get("/api/items/{item_id}", response_model=TrackingItemResponse, tags=["Items"])
def get_item(item_id: int, db: Session = Depends(get_db)):
    """Get a specific tracking item by ID"""
    item = db.query(TrackingItem).filter(TrackingItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    return item

@app.post("/api/items", response_model=TrackingItemResponse, status_code=201, tags=["Items"])
def create_item(item: TrackingItemCreate, db: Session = Depends(get_db)):
    """Create a new tracking item"""
    db_item = TrackingItem(
        title=item.title,
        description=item.description,
        status=item.status,
        priority=item.priority
    )
    db.add(db_item)
    db.commit()
    db.refresh(db_item)
    logger.info(f"Created new tracking item: {db_item.id}")
    return db_item

@app.put("/api/items/{item_id}", response_model=TrackingItemResponse, tags=["Items"])
def update_item(
    item_id: int,
    item: TrackingItemUpdate,
    db: Session = Depends(get_db)
):
    """Update a tracking item"""
    db_item = db.query(TrackingItem).filter(TrackingItem.id == item_id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item not found")
    
    update_data = item.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_item, field, value)
    
    db.add(db_item)
    db.commit()
    db.refresh(db_item)
    logger.info(f"Updated tracking item: {item_id}")
    return db_item

@app.delete("/api/items/{item_id}", status_code=204, tags=["Items"])
def delete_item(item_id: int, db: Session = Depends(get_db)):
    """Delete a tracking item"""
    db_item = db.query(TrackingItem).filter(TrackingItem.id == item_id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item not found")
    
    db.delete(db_item)
    db.commit()
    logger.info(f"Deleted tracking item: {item_id}")
    return None

# ============ Statistics Endpoints ============
@app.get("/api/stats", response_model=StatsResponse, tags=["Statistics"])
def get_stats(db: Session = Depends(get_db)):
    """Get tracking system statistics"""
    total = db.query(TrackingItem).count()
    pending = db.query(TrackingItem).filter(TrackingItem.status == "pending").count()
    in_progress = db.query(TrackingItem).filter(TrackingItem.status == "in_progress").count()
    completed = db.query(TrackingItem).filter(TrackingItem.status == "completed").count()
    cancelled = db.query(TrackingItem).filter(TrackingItem.status == "cancelled").count()
    
    return StatsResponse(
        total_items=total,
        pending_items=pending,
        in_progress_items=in_progress,
        completed_items=completed,
        cancelled_items=cancelled,
        average_priority="medium"
    )

# ============ Root Endpoint ============
@app.get("/", tags=["Root"])
def root():
    """Root endpoint with API information"""
    return {
        "message": "Tracking System API",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
