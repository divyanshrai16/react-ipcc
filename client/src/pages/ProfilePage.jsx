import React, { useEffect, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function getSessionToken() {
  try {
    const raw = localStorage.getItem('exam_session');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.token || null;
  } catch {
    return null;
  }
}

export default function ProfilePage({ role = 'student' }) {
  const { isDarkTheme, toggleTheme } = useTheme();
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    rollNumber: '',
    branch: '',
    section: '',
    bio: '',
  });
  
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    loadProfile();
  }, [role]);

  const loadProfile = async () => {
    try {
      setLoading(true);
      const token = getSessionToken();
      if (!token) return;

      const response = await fetch(`${API_BASE_URL}/api/v1/${role}/profile`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) return;

      const data = await response.json();
      setProfile((current) => ({
        ...current,
        name: data?.name || current.name,
        email: data?.email || current.email,
        phone: data?.phone || current.phone,
        rollNumber: data?.rollNumber || current.rollNumber,
        branch: data?.branch || current.branch,
        section: data?.section || current.section,
        bio: data?.bio || current.bio,
      }));
    } catch (err) {
      console.error('Failed to load profile:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        setError('Please select a valid image file');
        return;
      }

      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        setError('Photo must be less than 5MB');
        return;
      }

      setPhotoFile(file);
      const reader = new FileReader();
      reader.onload = (e) => setPhotoPreview(e.target.result);
      reader.readAsDataURL(file);
      setError('');
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setProfile({ ...profile, [name]: value });
  };

  const handleUploadPhoto = async () => {
    if (!photoFile) {
      setError('Please select a photo first');
      return;
    }

    try {
      setUploading(true);
      setError('');

      const token = getSessionToken();
      if (!token) {
        setError('Please sign in again before uploading a photo');
        return;
      }

      const formData = new FormData();
      formData.append('file', photoFile);

      const response = await fetch(`${API_BASE_URL}/api/v1/${role}/upload-photo`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.detail || result?.message || 'Failed to upload photo');
      }

      setSuccess('✅ Photo uploaded successfully and will be used for exam verification.');
      if (result?.photoUrl) {
        setPhotoPreview(`${API_BASE_URL}${result.photoUrl}`);
      }
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      console.error('Photo upload failed:', err);
      setError(err.message || 'Failed to upload photo');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async () => {
    try {
      setLoading(true);
      setError('');

      const token = getSessionToken();
      if (!token) {
        setError('Please sign in again before saving your profile');
        return;
      }

      if (!profile.name.trim()) {
        setError('Name is required');
        return;
      }

      if (!profile.email.trim()) {
        setError('Email is required');
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/v1/${role}/profile`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(profile),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.detail || result?.message || 'Failed to update profile');
      }

      setSuccess('✅ Profile updated successfully!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error('Profile update failed:', err);
      setError(err.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold font-['Syne']">Your Profile</h2>
          <p className="text-sm text-[var(--muted)] mt-1">Manage your account settings and profile photo</p>
        </div>
      </div>

      {/* Success/Error Messages */}
      {error && (
        <div className="bg-[rgba(255,79,106,.12)] border border-[rgba(255,79,106,.35)] rounded-lg p-4 text-sm text-[#ff4f6a]">
          {error}
        </div>
      )}
      
      {success && (
        <div className="bg-[rgba(0,229,160,.12)] border border-[rgba(0,229,160,.35)] rounded-lg p-4 text-sm text-[#00e5a0]">
          {success}
        </div>
      )}

      {/* Profile Photo Section */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)]">
          <h3 className="text-lg font-bold flex items-center gap-2">
            📸 Profile Photo
          </h3>
          <p className="text-xs text-[var(--muted)] mt-1">
            This photo will be used for face verification during exams. Choose a clear, frontal face photo with good lighting.
          </p>
        </div>
        
        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Photo Preview */}
            <div className="flex flex-col items-center">
              <div className="w-48 h-48 bg-[var(--surface2)] border-2 border-dashed border-[var(--border)] rounded-lg overflow-hidden flex items-center justify-center">
                {photoPreview ? (
                  <img 
                    src={photoPreview} 
                    alt="Profile preview" 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center">
                    <div className="text-4xl mb-2">📷</div>
                    <p className="text-xs text-[var(--muted)]">No photo yet</p>
                  </div>
                )}
              </div>
              <p className="text-xs text-[var(--muted)] mt-3 text-center">
                Recommended: JPG/PNG, max 5MB, 200x200px minimum
              </p>
            </div>

            {/* Upload Controls */}
            <div className="flex flex-col justify-center gap-4">
              <div>
                <label className="block text-sm font-bold mb-3">Select a photo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="w-full px-4 py-2 bg-[var(--surface2)] border border-[var(--border)] rounded-lg text-[var(--text)] file:bg-[#a78bfa] file:text-white file:border-0 file:rounded file:px-4 file:py-2 file:font-bold file:cursor-pointer hover:file:opacity-90"
                />
              </div>

              <button
                onClick={handleUploadPhoto}
                disabled={!photoFile || uploading}
                className="px-6 py-3 bg-gradient-to-r from-[#a78bfa] to-[#7c3aed] text-white rounded-lg font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
              >
                {uploading ? (
                  <>
                    <span className="animate-spin">⏳</span> Uploading...
                  </>
                ) : (
                  <>
                    📤 Upload Photo
                  </>
                )}
              </button>

              <p className="text-xs text-[var(--muted)]">
                ℹ️ Your profile photo will be used for identity verification during exams. Make sure to use a current, clear photo of your face.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Personal Information Section */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)]">
          <h3 className="text-lg font-bold flex items-center gap-2">
            👤 Personal Information
          </h3>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold mb-2">Full Name *</label>
              <input
                type="text"
                name="name"
                placeholder="John Doe"
                value={profile.name}
                onChange={handleInputChange}
                className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-2">Email *</label>
              <input
                type="email"
                name="email"
                placeholder="john@college.edu"
                value={profile.email}
                onChange={handleInputChange}
                className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-2">Phone Number</label>
              <input
                type="tel"
                name="phone"
                placeholder="+1-234-567-8900"
                value={profile.phone}
                onChange={handleInputChange}
                className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-2">Roll Number</label>
              <input
                type="text"
                name="rollNumber"
                placeholder="001"
                value={profile.rollNumber}
                onChange={handleInputChange}
                className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-2">Branch</label>
              <input
                type="text"
                name="branch"
                placeholder="Computer Science"
                value={profile.branch}
                onChange={handleInputChange}
                className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-2">Section</label>
              <input
                type="text"
                name="section"
                placeholder="A"
                value={profile.section}
                onChange={handleInputChange}
                className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">Bio</label>
            <textarea
              name="bio"
              rows="4"
              placeholder="Add a short bio or additional information..."
              value={profile.bio}
              onChange={handleInputChange}
              className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
            />
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex gap-3 justified-end">
        <button
          onClick={handleSaveProfile}
          disabled={loading}
          className="px-6 py-3 bg-gradient-to-r from-[#a78bfa] to-[#7c3aed] text-white rounded-lg font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          {loading ? '⏳ Saving...' : '💾 Save Profile'}
        </button>
      </div>

      {/* Security & Privacy Section */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)]">
          <h3 className="text-lg font-bold flex items-center gap-2">
            🔒 Security & Privacy
          </h3>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
            <p className="text-sm font-medium mb-2">📸 Face Verification Photo</p>
            <p className="text-xs text-[var(--muted)]">
              Your profile photo is used for identity verification during online proctored exams. The system will compare your face during the exam with your profile photo to ensure it's really you taking the test.
            </p>
          </div>

          <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
            <p className="text-sm font-medium mb-2">🔐 Data Privacy</p>
            <p className="text-xs text-[var(--muted)]">
              Your personal information and photo are encrypted and used only for examination purposes. We comply with all data protection regulations.
            </p>
          </div>

          <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
            <p className="text-sm font-medium mb-2">⚙️ Account Settings</p>
            <p className="text-xs text-[var(--muted)]">
              More account options, password changes, and privacy settings are available in your account settings.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
