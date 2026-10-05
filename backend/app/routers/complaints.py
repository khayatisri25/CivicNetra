import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.database import get_db
from app import crud, schemas, models
from app.auth import get_current_user
from app.services.ai_detection import detect_issue
from app.services.geocoding import reverse_geocode

router = APIRouter(prefix="/complaints", tags=["Complaints"])


@router.post("/analyze")
async def analyze_complaint_image(
    file: UploadFile = File(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    current_user: models.User = Depends(get_current_user),
):
    """
    Analyze an uploaded image with the trained CivicNetra YOLOv8 model and
    convert the user's GPS coordinates into a readable location.
    """
    detection = await detect_issue(file)
    location = reverse_geocode(latitude, longitude)

    issue_type = detection.get("issue_type")
    priority = {
        "Pothole": "High",
        "Damaged Road": "High",
        "Manhole": "High",
        "Garbage": "Medium",
    }.get(issue_type, "Medium")

    return {
        **detection,
        **location,
        "priority": priority,
        "title": (
            f"{issue_type} detected near {location['city']}"
            if issue_type and location["city"]
            else f"{issue_type} detected"
            if issue_type
            else "Civic issue detected"
        ),
    }

@router.post("", response_model=schemas.ComplaintResponse, status_code=201)
def create_complaint(
    complaint: schemas.ComplaintCreate, 
    db: Session = Depends(get_db), 
    current_user: models.User = Depends(get_current_user)
):
    return crud.create_complaint(db=db, complaint=complaint, user_id=current_user.id)

@router.get("", response_model=List[schemas.ComplaintResponse])
def get_all_complaints(
    skip: int = 0, 
    limit: int = 100, 
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return crud.get_complaints(db=db, skip=skip, limit=limit)

@router.get("/my", response_model=List[schemas.ComplaintResponse])
def get_my_complaints(
    skip: int = 0, 
    limit: int = 100, 
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return crud.get_my_complaints(db=db, user_id=current_user.id, skip=skip, limit=limit)

@router.get("/{complaint_id}", response_model=schemas.ComplaintResponse)
def get_complaint(
    complaint_id: uuid.UUID, 
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    complaint = crud.get_complaint(db, complaint_id)
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return complaint

@router.put("/{complaint_id}", response_model=schemas.ComplaintResponse)
def update_complaint(
    complaint_id: uuid.UUID,
    complaint_update: schemas.ComplaintUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return crud.update_complaint(db=db, complaint_id=complaint_id, complaint_update=complaint_update, user_id=current_user.id)

@router.delete("/{complaint_id}")
def delete_complaint(
    complaint_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return crud.delete_complaint(db=db, complaint_id=complaint_id, user_id=current_user.id)

@router.patch("/{complaint_id}/status", response_model=schemas.ComplaintResponse)
def update_complaint_status(
    complaint_id: uuid.UUID,
    status_update: schemas.ComplaintStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return crud.update_complaint_status(
        db=db, 
        complaint_id=complaint_id, 
        new_status=status_update.new_status, 
        user=current_user
    )

@router.get("/{complaint_id}/history", response_model=List[schemas.ComplaintStatusHistoryResponse])
def get_complaint_history(
    complaint_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return crud.get_complaint_history(db=db, complaint_id=complaint_id)
