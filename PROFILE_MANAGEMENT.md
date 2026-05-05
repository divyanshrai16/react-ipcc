# Profile Management System

## Overview
We've implemented a comprehensive profile management system for students and teachers that allows them to:
1. Upload and manage their profile photo
2. Edit personal information
3. Set their identity for face verification during exams

## Features

### 1. Profile Photo Management
- **Purpose**: The uploaded photo is used for **face verification during exams**
- **Requirements**: JPG/PNG format, max 5MB, minimum 200x200px
- **Storage**: Photos are stored in `/backend/student_photos/` and `/backend/teacher_photos/`
- **Usage**: During exam proctoring, the student's face is compared against their profile photo to ensure identity verification

### 2. Personal Information
Students can edit:
- Full Name
- Email Address
- Phone Number
- Roll Number
- Branch
- Section
- Bio

Teachers can edit:
- Full Name
- Email Address
- Phone Number
- Bio

### 3. Face Verification Integration
When a student takes an exam:
1. The face verification system loads their profile photo from the portal
2. Uses AI-powered face detection and matching
3. Compares their current face with the profile photo
4. Ensures the person taking the exam matches the registered identity

## API Endpoints

### Student Endpoints
- `GET /api/v1/student/profile` - Get profile information
- `POST /api/v1/student/upload-photo` - Upload profile photo
- `PUT /api/v1/student/profile` - Update profile information

### Teacher Endpoints
- `GET /api/v1/teacher/profile` - Get profile information
- `POST /api/v1/teacher/upload-photo` - Upload profile photo
- `PUT /api/v1/teacher/profile` - Update profile information

## Frontend Components

### ProfilePage.jsx
Located at: `client/src/pages/ProfilePage.jsx`

Reusable component that handles:
- Profile photo upload with preview
- Personal information form
- Form validation
- Error and success messaging
- Backend API integration

### Integration with Pages
- **StudentPage.jsx**: Profile tab added to student navigation
- **TeacherPage.jsx**: Profile tab added to teacher navigation

## Backend Implementation

### Database Integration
- Stores profile updates in `erp_users` table
- Stores photos in filesystem with user ID as filename
- Supports concurrent user uploads

### File Storage
- Student photos: `/backend/student_photos/{student_id}.{extension}`
- Teacher photos: `/backend/teacher_photos/{teacher_id}.{extension}`

## Security & Privacy
1. **Authorization**: Only authenticated users can upload/edit their own profile
2. **File Validation**: Type checking and size limits enforced
3. **Data Encryption**: Recommended to use HTTPS in production
4. **Access Control**: Photos are served only to authorized users during exams

## How It Works During Exams

### Face Verification Flow
1. Student starts exam in ProctorShield
2. Exam room establishes secure connection with lifekit
3. Face detection engine starts
4. System loads student's profile photo from `/student_photos/`
5. Captures real-time video from student's camera
6. Uses AI to detect faces and extract facial features
7. Compares current face with profile photo
8. Flags suspicious activity if faces don't match

### Important Notes
- Profile photo should be a **clear, frontal face photo** with good lighting
- Photo should be **recent** to match current appearance
- Background should be neutral/simple
- Ensure face is clearly visible (not covered by glasses, masks, etc.)

## Testing the Feature

### 1. Access Profile Page
- Log in as student or teacher
- Look at sidebar navigation
- Click on "👤 Profile" tab

### 2. Upload Photo
1. Click "Choose File" button
2. Select a JPG or PNG image (max 5MB)
3. Click "📤 Upload Photo"
4. Verify success message appears

### 3. Edit Profile
1. Fill in personal information fields
2. Click "💾 Save Profile"
3. Verify success message appears

### 4. Verify Storage
- Check `/backend/student_photos/` for uploaded files
- Files should be named `{user_id}.{extension}`

## Future Enhancements

1. **Photo Cropping**: Add ability to crop photo to face only
2. **Photo Quality Check**: AI-powered validation to ensure photo quality
3. **Face Template Extraction**: Pre-extract facial template for faster verification
4. **Multiple Photos**: Allow backup photos for verification
5. **Photo History**: Track photo change history for audit trails
6. **Real-time Verification**: Show face match percentage during exam
7. **Liveness Detection**: Ensure photo is current by doing liveness checks

## Troubleshooting

### Photo Not Uploading
- Check file type is JPG or PNG
- Verify file size is under 5MB
- Check browser console for errors
- Verify backend has write permissions to upload directory

### Profile Not Saving
- Ensure Name and Email fields are not empty
- Check internet connection
- Verify backend API is running
- Check browser console for error messages

### Face Verification Failing
- Ensure profile photo is clear and recent
- Good lighting in exam room
- Ensure face is visible and not covered
- Try updating profile photo
