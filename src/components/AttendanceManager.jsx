import React, { useState, useEffect, useRef } from 'react';
import { 
  PlusCircle, MapPin, Activity, Clock, UserCheck, CheckCircle, XCircle, 
  Calendar, ShieldAlert, Trash2, Upload, FileSpreadsheet, Download, AlertCircle, X 
} from 'lucide-react';

export default function AttendanceManager({
  currentRole,
  users,
  courses,
  attendanceSessions,
  attendanceRecords,
  enrollments = [],
  onAddAttendanceSession,
  onToggleAttendanceSession,
  onDeleteAttendanceSession,
  onMarkAttendance,
  onBulkMarkAttendance,
  onDeleteAttendanceRecord,
  activeCourseId
}) {
  const user = users.find(u => u.id === currentRole) || users[0];
  const isLecturer = user.role === 'lecturer';

  // Lecturer Form & Selection States
  const [topic, setTopic] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState(activeCourseId || courses[0]?.id || '');
  const [activeSessionIdForLogs, setActiveSessionIdForLogs] = useState(null);
  const [manualSearchQuery, setManualSearchQuery] = useState('');
  const [selectedStudentForManual, setSelectedStudentForManual] = useState(null);
  const [showManualDropdown, setShowManualDropdown] = useState(false);
  const [lecturerAttendanceTab, setLecturerAttendanceTab] = useState('single'); // 'single' or 'aggregated'
  const [cumulativeSearchQuery, setCumulativeSearchQuery] = useState('');

  // Bulk Paper Attendance CSV Upload States
  const bulkCsvInputRef = useRef(null);
  const [showBulkUploadPanel, setShowBulkUploadPanel] = useState(false);
  const [bulkCsvFileName, setBulkCsvFileName] = useState('');
  const [bulkPastedText, setBulkPastedText] = useState('');
  const [bulkParsedRows, setBulkParsedRows] = useState([]);
  const [bulkUploadError, setBulkUploadError] = useState('');
  const [isUploadingBulk, setIsUploadingBulk] = useState(false);

  // Student Location Retrieval States
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [manualGpsInput, setManualGpsInput] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');

  useEffect(() => {
    if (activeCourseId && courses.some(c => c.id === activeCourseId)) {
      setSelectedCourseId(activeCourseId);
    } else if ((!selectedCourseId || !courses.some(c => c.id === selectedCourseId)) && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [activeCourseId, courses]);

  // Reset bulk upload preview when switching sessions
  useEffect(() => {
    setBulkCsvFileName('');
    setBulkPastedText('');
    setBulkParsedRows([]);
    setBulkUploadError('');
  }, [activeSessionIdForLogs]);

  // Start Session (Lecturer)
  const handleInitiateSession = (e) => {
    e.preventDefault();
    if (!topic.trim()) {
      alert('Please write a session topic or title.');
      return;
    }

    const newSession = {
      id: 'session_' + Date.now().toString(),
      course_id: selectedCourseId,
      courseId: selectedCourseId,
      title: topic.trim(),
      is_active: true,
      isActive: true,
      created_at: new Date().toISOString()
    };

    onAddAttendanceSession(newSession);
    setTopic('');
  };

  // Toggle active status
  const handleToggleActive = (sessionId, currentStatus) => {
    onToggleAttendanceSession(sessionId, !currentStatus);
  };

  // Export roster as CSV (opens in Excel)
  const handleExportCSV = (session, records) => {
    if (!session || records.length === 0) return;
    
    // Define headers
    const headers = ['Student Name', 'Reg Number', 'Check-in Timestamp', 'Latitude', 'Longitude', 'Device IP Address'];
    
    // Map records to CSV rows
    const rows = records.map(r => {
      const studentName = r.student_name || r.studentName || '';
      const regNo = r.reg_no || r.regNo || '';
      const timestamp = r.marked_at || r.markedAt || '';
      const lat = r.gps_lat || r.gpsLat || 'Bypassed';
      const lng = r.gps_lng || r.gpsLng || 'Bypassed';
      const ip = r.ip_address || r.ipAddress || 'Unknown';
      
      return [
        `"${studentName.replace(/"/g, '""')}"`,
        `"${regNo.replace(/"/g, '""')}"`,
        `"${timestamp}"`,
        `"${lat}"`,
        `"${lng}"`,
        `"${ip}"`
      ];
    });

    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    
    // Filename formatting
    const safeTitle = session.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    link.setAttribute('download', `Attendance_${safeTitle || 'roster'}.csv`);
    
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCumulativeCSV = (sessions, enrolledStudentsList) => {
    if (sessions.length === 0 || enrolledStudentsList.length === 0) return;
    
    // Sort sessions oldest first
    const sortedSessions = [...sessions].sort((a, b) => new Date(a.created_at || a.createdAt || 0) - new Date(b.created_at || b.createdAt || 0));
    
    // Headers: Student Name, Reg Number, Week 1, ..., Overall %
    const headers = ['Student Name', 'Reg Number', ...sortedSessions.map(s => s.title), 'Overall Percentage'];
    
    const rows = enrolledStudentsList.map(student => {
      let presentCount = 0;
      const weeklyCheckins = sortedSessions.map(session => {
        const isPresent = attendanceRecords.some(r => 
          (r.session_id === session.id || r.sessionId === session.id) && 
          (r.student_id === student.id || r.studentId === student.id)
        );
        if (isPresent) {
          presentCount++;
          return 'Present';
        }
        return 'Absent';
      });
      
      const totalSessions = sortedSessions.length;
      const percentage = totalSessions > 0 ? ((presentCount / totalSessions) * 100).toFixed(1) + '%' : '0%';
      
      return [
        `"${student.name.replace(/"/g, '""')}"`,
        `"${student.email.replace(/"/g, '""')}"`,
        ...weeklyCheckins.map(val => `"${val}"`),
        `"${percentage}"`
      ];
    });

    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    
    const courseCode = courses.find(c => c.id === selectedCourseId)?.code || 'course';
    link.setAttribute('download', `Cumulative_Attendance_${courseCode.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.csv`);
    
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Mark Attendance (Student)
  const handleMarkPresent = (session) => {
    setIsGettingLocation(true);
    setGpsError('');
    setManualGpsInput(false);

    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      setIsGettingLocation(false);
      setManualGpsInput(true);
      return;
    }

    const options = {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 0
    };

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        submitAttendance(session.id, lat, lng);
      },
      (error) => {
        console.warn('Geolocation error:', error);
        let errorMsg = 'Failed to retrieve location. ';
        if (error.code === error.PERMISSION_DENIED) {
          errorMsg += 'Location permission denied by browser.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          errorMsg += 'Location details are currently unavailable.';
        } else if (error.code === error.TIMEOUT) {
          errorMsg += 'Location request timed out.';
        } else {
          errorMsg += error.message;
        }
        setGpsError(errorMsg);
        setIsGettingLocation(false);
        setManualGpsInput(true); // Open manual coordinates input as a fallback
      },
      options
    );
  };

  // Final submission execution
  const submitAttendance = async (sessionId, lat, lng) => {
    let clientIp = 'Unknown';
    try {
      const res = await fetch('https://api.ipify.org?format=json');
      const data = await res.json();
      clientIp = data.ip || 'Unknown';
    } catch (err) {
      console.warn('IP retrieval failed:', err);
    }

    const newRecord = {
      id: 'record_' + Date.now().toString(),
      session_id: sessionId,
      sessionId: sessionId,
      student_id: user.id,
      studentId: user.id,
      student_name: user.name,
      studentName: user.name,
      reg_no: user.email, // email contains registration number
      regNo: user.email,
      marked_at: new Date().toISOString(),
      markedAt: new Date().toISOString(),
      gps_lat: lat ? parseFloat(lat) : null,
      gpsLat: lat ? parseFloat(lat) : null,
      gps_lng: lng ? parseFloat(lng) : null,
      gpsLng: lng ? parseFloat(lng) : null,
      ip_address: clientIp,
      ipAddress: clientIp
    };

    onMarkAttendance(newRecord);
    setIsGettingLocation(false);
    setGpsError('');
    setManualGpsInput(false);
  };

  const handleMarkManualAttendance = (student, sessionId) => {
    if (!student) return;
    
    const newRecord = {
      id: 'record_' + Date.now().toString(),
      session_id: sessionId,
      sessionId: sessionId,
      student_id: student.id,
      studentId: student.id,
      student_name: student.name,
      studentName: student.name,
      reg_no: student.email,
      regNo: student.email,
      marked_at: new Date().toISOString(),
      markedAt: new Date().toISOString(),
      gps_lat: null,
      gpsLat: null,
      gps_lng: null,
      gpsLng: null,
      ip_address: 'Lecturer Added',
      ipAddress: 'Lecturer Added'
    };
    
    onMarkAttendance(newRecord);
    setManualSearchQuery('');
    setSelectedStudentForManual(null);
  };

  // Download sample CSV template for paper attendance upload
  const handleDownloadSampleAttendanceCSV = () => {
    const sample = [
      'REGNO,FULLNAME',
      'FUD/CSC/22/1001,Haruna Usman',
      'FUD/CSC/22/1002,Aisha Bello'
    ].join('\n');
    const blob = new Blob(['\uFEFF' + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'Paper_Attendance_Template.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Parse paper attendance CSV or pasted text and match against course/system students
  const parseBulkAttendanceText = (text, sessionId) => {
    setBulkUploadError('');
    if (!text || !text.trim()) {
      setBulkUploadError('No attendance entries found. Please upload a CSV file or paste student details.');
      setBulkParsedRows([]);
      return;
    }

    const sessionObj = attendanceSessions.find(s => s.id === sessionId);
    const sessionCourseId = sessionObj?.course_id || sessionObj?.courseId || activeCourseId || selectedCourseId;

    const allStudents = users.filter(u => u.role === 'student');
    const enrolledIds = new Set(
      enrollments
        .filter(e => (e.course_id === sessionCourseId || e.courseId === sessionCourseId))
        .map(e => e.student_id || e.studentId)
    );
    const enrolledPool = allStudents.filter(u => enrolledIds.has(u.id));

    const presentIds = new Set(
      attendanceRecords
        .filter(r => (r.session_id === sessionId || r.sessionId === sessionId))
        .map(r => r.student_id || r.studentId)
    );

    const normReg = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').trim();
    const normName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const normTokens = (s) => normName(s).split(' ').filter(Boolean).sort().join(' ');

    const findMatchingStudent = (regInput, nameInput) => {
      const rKey = normReg(regInput);
      const nKey = normName(nameInput);
      const tKey = normTokens(nameInput);

      const searchInPool = (pool) => {
        if (rKey) {
          const byReg = pool.find(u => normReg(u.email) === rKey);
          if (byReg) return byReg;
        }
        if (nKey) {
          const byExactName = pool.find(u => normName(u.name) === nKey);
          if (byExactName) return byExactName;
          if (tKey) {
            const byTokenName = pool.find(u => normTokens(u.name) === tKey);
            if (byTokenName) return byTokenName;
          }
        }
        // Fallback: if single-column input was placed in regInput or nameInput
        const single = regInput || nameInput;
        if (single) {
          const sReg = normReg(single);
          const sName = normName(single);
          const sTok = normTokens(single);
          return (
            pool.find(u => normReg(u.email) === sReg) ||
            pool.find(u => normName(u.name) === sName) ||
            (sTok ? pool.find(u => normTokens(u.name) === sTok) : null) ||
            null
          );
        }
        return null;
      };

      const inCourse = searchInPool(enrolledPool);
      if (inCourse) return { student: inCourse, isEnrolledInCourse: true };
      const inSystem = searchInPool(allStudents);
      if (inSystem) return { student: inSystem, isEnrolledInCourse: false };
      return { student: null, isEnrolledInCourse: false };
    };

    const cleanText = String(text || '').replace(/^\uFEFF/, '');
    const lines = cleanText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const nonEmptyLines = lines.map(l => l.trim()).filter(Boolean);
    const usesTabs = nonEmptyLines.length > 0 && nonEmptyLines[0].includes('\t') && !nonEmptyLines[0].includes(',');

    const splitLine = (line) => {
      if (usesTabs) {
        return line.split('\t').map(p => p.trim().replace(/^"|"$/g, '').trim());
      }
      return line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(p => {
        let clean = p.trim();
        if (clean.startsWith('"') && clean.endsWith('"')) {
          clean = clean.substring(1, clean.length - 1).trim();
        }
        return clean;
      });
    };

    const looksLikeRegNo = (str) => {
      if (!str) return false;
      const s = str.trim();
      return (/[/-]/.test(s) && /\d/.test(s)) || (/^[A-Za-z0-9/_-]+$/.test(s) && /\d{2,}/.test(s));
    };

    const isPureSerial = (str) => {
      if (!str) return false;
      const s = str.trim().toLowerCase();
      return /^\d+\.?$/.test(s) || s === 's/n' || s === 'sn' || s === 'no' || s === 'no.';
    };

    let headerMap = null;
    const parsed = [];
    const seenStudentIds = new Set();

    for (const rawLine of lines) {
      const cleanLine = rawLine.trim();
      if (!cleanLine) continue;

      const parts = splitLine(cleanLine);

      const isHeader = parts.some(p => {
        const lp = p.toLowerCase().replace(/[^a-z0-9\s/_-]/g, '').trim();
        return lp === 'regno' || lp === 'reg no' || lp === 'reg_no' ||
               lp === 'registration number' || lp === 'registration no' ||
               lp === 'fullname' || lp === 'full name' || lp === 'full_name' ||
               lp === 'student name' || lp === 'student_name' || lp === 'name' ||
               lp.includes('matric') || lp === 's/n' || lp === 'sn';
      });

      if (isHeader) {
        const map = { regNo: -1, name: -1, firstName: -1, lastName: -1 };
        parts.forEach((p, idx) => {
          const lp = p.toLowerCase().replace(/[^a-z0-9\s/_-]/g, '').trim();
          if (map.regNo === -1 && (lp === 'regno' || lp === 'reg no' || lp === 'reg_no' || lp.includes('reg') || lp.includes('matric') || lp === 'student id' || lp === 'student_id')) {
            map.regNo = idx;
          } else if (map.firstName === -1 && (lp === 'first name' || lp === 'firstname' || lp === 'first_name' || lp === 'other names')) {
            map.firstName = idx;
          } else if (map.lastName === -1 && (lp === 'last name' || lp === 'lastname' || lp === 'last_name' || lp === 'surname')) {
            map.lastName = idx;
          } else if (map.name === -1 && (lp === 'fullname' || lp === 'full name' || lp === 'full_name' || lp === 'name' || lp === 'student name' || lp === 'student_name')) {
            map.name = idx;
          }
        });
        if (map.regNo !== -1 || map.name !== -1 || map.firstName !== -1 || map.lastName !== -1) {
          headerMap = map;
        }
        continue;
      }

      let regNoInput = '';
      let nameInput = '';

      if (headerMap) {
        regNoInput = headerMap.regNo !== -1 ? (parts[headerMap.regNo] || '').trim() : '';
        if (headerMap.name !== -1) {
          nameInput = (parts[headerMap.name] || '').trim();
        } else if (headerMap.firstName !== -1 || headerMap.lastName !== -1) {
          const ln = headerMap.lastName !== -1 ? (parts[headerMap.lastName] || '').trim() : '';
          const fn = headerMap.firstName !== -1 ? (parts[headerMap.firstName] || '').trim() : '';
          nameInput = [ln, fn].filter(Boolean).join(' ').trim();
        }
      } else {
        const activeParts = [...parts];
        if (activeParts.length >= 2 && isPureSerial(activeParts[0])) {
          activeParts.shift();
        }
        if (activeParts.length === 1) {
          if (looksLikeRegNo(activeParts[0])) {
            regNoInput = activeParts[0];
          } else {
            nameInput = activeParts[0];
          }
        } else if (activeParts.length >= 2) {
          if (looksLikeRegNo(activeParts[0]) && !looksLikeRegNo(activeParts[1])) {
            regNoInput = activeParts[0];
            nameInput = activeParts[1];
          } else if (!looksLikeRegNo(activeParts[0]) && looksLikeRegNo(activeParts[1])) {
            nameInput = activeParts[0];
            regNoInput = activeParts[1];
          } else {
            regNoInput = activeParts[0];
            nameInput = activeParts[1];
          }
        }
      }

      nameInput = nameInput.replace(/^\d+[\s.-]+/, '').trim();
      regNoInput = regNoInput.trim();
      if (!regNoInput && !nameInput) continue;

      const { student, isEnrolledInCourse } = findMatchingStudent(regNoInput, nameInput);
      let status = 'unmatched';
      if (student) {
        if (presentIds.has(student.id)) {
          status = 'already_present';
        } else if (seenStudentIds.has(student.id)) {
          status = 'duplicate';
        } else {
          status = 'ready';
          seenStudentIds.add(student.id);
        }
      }

      parsed.push({
        rawInput: [regNoInput, nameInput].filter(Boolean).join(' — '),
        regNoInput,
        nameInput,
        matchedStudent: student,
        isEnrolledInCourse,
        status
      });
    }

    if (parsed.length === 0) {
      setBulkUploadError('No valid rows detected in the file/text. Please check the format.');
      setBulkParsedRows([]);
      return;
    }

    setBulkParsedRows(parsed);
  };

  const handleBulkFileUpload = (e, sessionId) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setBulkCsvFileName(file.name);
    setBulkUploadError('');
    const reader = new FileReader();
    reader.onload = (evt) => {
      parseBulkAttendanceText(evt.target.result, sessionId);
    };
    reader.onerror = () => {
      setBulkUploadError('Failed to read the selected CSV file. Please try again.');
      setBulkParsedRows([]);
    };
    reader.readAsText(file);
  };

  const handleCommitBulkAttendance = async (sessionId) => {
    const readyRows = bulkParsedRows.filter(r => r.status === 'ready' && r.matchedStudent);
    if (readyRows.length === 0) {
      setBulkUploadError('No new matched students are ready to mark present.');
      return;
    }

    setIsUploadingBulk(true);
    setBulkUploadError('');
    try {
      const nowIso = new Date().toISOString();
      const baseTs = Date.now();
      const newRecords = readyRows.map((row, idx) => ({
        id: `record_${baseTs}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
        session_id: sessionId,
        sessionId: sessionId,
        student_id: row.matchedStudent.id,
        studentId: row.matchedStudent.id,
        student_name: row.matchedStudent.name,
        studentName: row.matchedStudent.name,
        reg_no: row.matchedStudent.email,
        regNo: row.matchedStudent.email,
        marked_at: nowIso,
        markedAt: nowIso,
        gps_lat: null,
        gpsLat: null,
        gps_lng: null,
        gpsLng: null,
        ip_address: 'Paper CSV Upload',
        ipAddress: 'Paper CSV Upload'
      }));

      if (onBulkMarkAttendance) {
        const ok = await onBulkMarkAttendance(newRecords);
        if (ok) {
          setBulkParsedRows([]);
          setBulkPastedText('');
          setBulkCsvFileName('');
          setShowBulkUploadPanel(false);
        }
      } else {
        for (const rec of newRecords) {
          await onMarkAttendance(rec);
        }
        setBulkParsedRows([]);
        setBulkPastedText('');
        setBulkCsvFileName('');
        setShowBulkUploadPanel(false);
      }
    } finally {
      setIsUploadingBulk(false);
    }
  };

  const handleManualSubmit = (e, sessionId) => {
    e.preventDefault();
    if (!manualLat || !manualLng) {
      alert('Please fill out coordinates or select Skip.');
      return;
    }
    submitAttendance(sessionId, manualLat, manualLng);
  };

  // Helper date formatter
  const formatDate = (isoString) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString(undefined, { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric', 
        hour: '2-digit', 
        minute: '2-digit' 
      });
    } catch (err) {
      return isoString || 'Just now';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Introduction Banner */}
      <div className="card" style={{ padding: '24px', background: 'linear-gradient(135deg, rgba(10, 92, 54, 0.03) 0%, rgba(223, 177, 25, 0.03) 100%)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
          <div style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '10px', borderRadius: 'var(--radius-md)' }}>
            <MapPin size={24} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-title)', marginBottom: '6px' }}>
              GPS Location-Verified Attendance Register
            </h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
              {isLecturer 
                ? 'Initiate digital attendance registers for your live classes. Monitor student attendance and cross-check physical presence with automatic GPS coordinate mapping.' 
                : 'Mark your presence during active lectures. Geolocation verification is required to confirm your presence in the classroom.'}
            </p>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isLecturer ? '1fr 2.1fr' : '1fr', gap: '30px', alignItems: 'start' }}>
        
        {/* ==================== LECTURER CONTROLS ==================== */}
        {isLecturer && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Start attendance session */}
            <div className="card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px', color: 'var(--primary)' }}>
                <PlusCircle size={20} />
                <h3 style={{ fontSize: '1rem', fontWeight: '800', margin: 0 }}>Initiate Register</h3>
              </div>

              <form onSubmit={handleInitiateSession} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">Associated Course</label>
                  <select 
                    className="form-select"
                    value={selectedCourseId}
                    onChange={e => setSelectedCourseId(e.target.value)}
                    required
                  >
                    {courses.map(course => (
                      <option key={course.id} value={course.id}>{course.code} - {course.name}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Session Topic / Title</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="e.g. Week 4: Software Lifecycles"
                    value={topic}
                    onChange={e => setTopic(e.target.value)}
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '10px' }}>
                  Open Attendance Session
                </button>
              </form>
            </div>

            {/* List of active/closed sessions */}
            <div className="card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <Activity size={18} style={{ color: 'var(--secondary)' }} />
                <h3 style={{ fontSize: '0.95rem', fontWeight: '800', margin: 0 }}>Session Logs History</h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {attendanceSessions.filter(s => {
                  return courses.some(c => c.id === s.course_id || c.id === s.courseId);
                }).map(s => {
                  const course = courses.find(c => c.id === s.course_id || c.id === s.courseId);
                  const isActive = s.is_active !== false && s.isActive !== false;
                  
                  return (
                    <div 
                      key={s.id} 
                      onClick={() => setActiveSessionIdForLogs(s.id)}
                      style={{
                        padding: '12px',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: activeSessionIdForLogs === s.id ? 'rgba(10, 92, 54, 0.04)' : 'var(--bg-app)',
                        borderColor: activeSessionIdForLogs === s.id ? 'var(--primary)' : 'var(--border)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="badge badge-primary" style={{ fontSize: '0.6rem' }}>{course ? course.code : 'General'}</span>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: '8px',
                          fontSize: '0.65rem',
                          fontWeight: 'bold',
                          backgroundColor: isActive ? 'rgba(22, 163, 74, 0.1)' : 'rgba(100, 116, 139, 0.1)',
                          color: isActive ? 'var(--primary)' : 'var(--text-muted)'
                        }}>
                          {isActive ? 'Active' : 'Closed'}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-title)' }}>
                        {s.title}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        <span>{formatDate(s.created_at)}</span>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleActive(s.id, isActive);
                            }}
                            className="btn btn-outline"
                            style={{ padding: '2px 6px', height: '20px', fontSize: '0.65rem' }}
                          >
                            {isActive ? 'Close' : 'Open'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm('Delete this session and all its records?')) {
                                onDeleteAttendanceSession(s.id);
                                if (activeSessionIdForLogs === s.id) setActiveSessionIdForLogs(null);
                              }
                            }}
                            className="btn btn-outline btn-danger"
                            style={{ padding: '2px 6px', height: '20px', fontSize: '0.65rem', color: 'var(--color-danger)', borderColor: 'rgba(220, 38, 38, 0.15)' }}
                          >
                            Del
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {attendanceSessions.length === 0 && (
                  <div style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', padding: '20px' }}>
                    No registers opened yet.
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* LECTURER RIGHT COLUMN: Student Logs for selected session */}
        {isLecturer && (
          <div className="card" style={{ padding: '24px' }}>
            
            {/* View Mode Tabs Selector */}
            <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden', marginBottom: '20px', maxWidth: '380px' }}>
              <button
                type="button"
                onClick={() => {
                  setLecturerAttendanceTab('single');
                  setCumulativeSearchQuery('');
                }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  backgroundColor: lecturerAttendanceTab === 'single' ? 'var(--primary)' : 'transparent',
                  color: lecturerAttendanceTab === 'single' ? 'white' : 'var(--text-title)',
                  border: 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Session Register Logs
              </button>
              <button
                type="button"
                onClick={() => {
                  setLecturerAttendanceTab('aggregated');
                  setCumulativeSearchQuery('');
                }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  backgroundColor: lecturerAttendanceTab === 'aggregated' ? 'var(--primary)' : 'transparent',
                  color: lecturerAttendanceTab === 'aggregated' ? 'white' : 'var(--text-title)',
                  border: 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Cumulative Roster Matrix
              </button>
            </div>

            {lecturerAttendanceTab === 'single' ? (
              <>
                <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '14px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-title)' }}>
                      Roster Logs Roster Summary
                    </h3>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                      {activeSessionIdForLogs 
                        ? `Viewing entries for: "${attendanceSessions.find(s => s.id === activeSessionIdForLogs)?.title}"`
                        : 'Select an attendance session from the left column to audit student check-in details.'}
                    </p>
                  </div>

                  {activeSessionIdForLogs && (() => {
                    const currentSession = attendanceSessions.find(s => s.id === activeSessionIdForLogs);
                    const isSessionActive = currentSession ? (currentSession.is_active !== false && currentSession.isActive !== false) : false;
                    const records = attendanceRecords.filter(r => r.session_id === activeSessionIdForLogs || r.sessionId === activeSessionIdForLogs);
                    
                    if (!isSessionActive && records.length > 0) {
                      return (
                        <button
                          onClick={() => handleExportCSV(currentSession, records)}
                          style={{ 
                            display: 'inline-flex', 
                            alignItems: 'center', 
                            gap: '6px', 
                            height: '32px', 
                            backgroundColor: '#107c41', 
                            color: 'white',
                            border: 'none',
                            fontSize: '0.75rem',
                            fontWeight: 'bold',
                            borderRadius: 'var(--radius-sm)',
                            padding: '0 12px',
                            cursor: 'pointer',
                            transition: 'background-color 0.2s'
                          }}
                        >
                          📥 Export to Excel
                        </button>
                      );
                    }
                    return null;
                  })()}
                </div>

                {activeSessionIdForLogs ? (() => {
                  const records = attendanceRecords.filter(r => r.session_id === activeSessionIdForLogs || r.sessionId === activeSessionIdForLogs);
                  
                  // Get enrolled students for the manual check-in dropdown
                  const enrolledStudents = users.filter(u => {
                    if (u.role !== 'student') return false;
                    return enrollments.some(e => 
                      e.studentId === u.id && 
                      (e.courseId === activeCourseId || e.course_id === activeCourseId)
                    );
                  });
                  
                  const presentStudentIds = new Set(records.map(r => r.student_id || r.studentId));
                  const absentStudents = enrolledStudents.filter(u => !presentStudentIds.has(u.id));

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      {/* Manual check-in section for lecturer */}
                      {isLecturer && (() => {
                        const matchedAbsent = manualSearchQuery.trim() && !selectedStudentForManual
                          ? absentStudents.filter(s => 
                              s.name.toLowerCase().includes(manualSearchQuery.toLowerCase()) || 
                              s.email.toLowerCase().includes(manualSearchQuery.toLowerCase())
                            )
                          : [];

                        const readyCount = bulkParsedRows.filter(r => r.status === 'ready').length;
                        const alreadyPresentCount = bulkParsedRows.filter(r => r.status === 'already_present').length;
                        const unmatchedCount = bulkParsedRows.filter(r => r.status === 'unmatched').length;

                        return (
                          <div style={{ 
                            position: 'relative', 
                            padding: '16px', 
                            backgroundColor: 'rgba(10, 92, 54, 0.02)', 
                            border: '1px solid var(--border)', 
                            borderRadius: 'var(--radius-md)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px'
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                              <div style={{ fontSize: '0.82rem', fontWeight: 'bold', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <UserCheck size={16} />
                                Manual Roster Check-In
                              </div>

                              <button
                                type="button"
                                className={showBulkUploadPanel ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                                onClick={() => setShowBulkUploadPanel(prev => !prev)}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', padding: '5px 12px' }}
                              >
                                <Upload size={14} />
                                {showBulkUploadPanel ? 'Hide Bulk Paper CSV Upload' : 'Bulk Upload Paper Attendance (CSV)'}
                              </button>
                            </div>

                            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                              <div style={{ flex: '1 1 240px', position: 'relative' }}>
                                <input 
                                  type="text" 
                                  className="form-input" 
                                  placeholder="Search student name or registration number..." 
                                  value={manualSearchQuery}
                                  onChange={e => {
                                    setManualSearchQuery(e.target.value);
                                    setSelectedStudentForManual(null);
                                    setShowManualDropdown(true);
                                  }}
                                  onFocus={() => setShowManualDropdown(true)}
                                  style={{ height: '36px', fontSize: '0.85rem', paddingRight: '32px', width: '100%' }}
                                />
                                {manualSearchQuery && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setManualSearchQuery('');
                                      setSelectedStudentForManual(null);
                                    }}
                                    style={{
                                      position: 'absolute',
                                      right: '10px',
                                      top: '50%',
                                      transform: 'translateY(-50%)',
                                      background: 'none',
                                      border: 'none',
                                      cursor: 'pointer',
                                      color: 'var(--text-muted)'
                                    }}
                                  >
                                    <XCircle size={16} />
                                  </button>
                                )}
                                
                                {showManualDropdown && matchedAbsent.length > 0 && (
                                  <div style={{
                                    position: 'absolute',
                                    top: '38px',
                                    left: 0,
                                    right: 0,
                                    backgroundColor: 'var(--bg-card)',
                                    border: '1px solid var(--border)',
                                    borderRadius: 'var(--radius-sm)',
                                    boxShadow: 'var(--shadow-lg)',
                                    zIndex: 10,
                                    maxHeight: '180px',
                                    overflowY: 'auto'
                                  }}>
                                    {matchedAbsent.map(student => (
                                      <div
                                        key={student.id}
                                        onClick={() => {
                                          setSelectedStudentForManual(student);
                                          setManualSearchQuery(`${student.name} (${student.email})`);
                                          setShowManualDropdown(false);
                                        }}
                                        style={{
                                          padding: '10px 12px',
                                          fontSize: '0.8rem',
                                          cursor: 'pointer',
                                          borderBottom: '1px solid var(--border)',
                                          transition: 'background-color 0.2s'
                                        }}
                                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(10, 92, 54, 0.05)'}
                                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                                      >
                                        <div style={{ fontWeight: 'bold' }}>{student.name}</div>
                                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{student.email}</div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={!selectedStudentForManual}
                                onClick={() => {
                                  if (selectedStudentForManual) {
                                    handleMarkManualAttendance(selectedStudentForManual, activeSessionIdForLogs);
                                  }
                                }}
                                style={{ height: '36px', padding: '0 16px', fontSize: '0.8rem' }}
                              >
                                Check In
                              </button>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                * For students without smartphones/connectivity
                              </span>
                            </div>

                            {/* Expandable Bulk Paper Attendance CSV Uploader */}
                            {showBulkUploadPanel && (
                              <div style={{
                                marginTop: '6px',
                                padding: '16px',
                                backgroundColor: 'var(--bg-card)',
                                border: '1px solid var(--primary)',
                                borderRadius: 'var(--radius-md)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '14px'
                              }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
                                    <FileSpreadsheet size={18} />
                                    <div>
                                      <div style={{ fontSize: '0.88rem', fontWeight: '800' }}>
                                        Bulk Upload Paper Attendance (CSV / Paste)
                                      </div>
                                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                        Upload a CSV containing Reg Numbers and/or Student Names transcribed from paper attendance sheets.
                                      </div>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={handleDownloadSampleAttendanceCSV}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem' }}
                                  >
                                    <Download size={13} />
                                    Sample CSV
                                  </button>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                                  {/* CSV File Upload */}
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => bulkCsvInputRef.current?.click()}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        bulkCsvInputRef.current?.click();
                                      }
                                    }}
                                    style={{
                                      border: '2px dashed var(--border)',
                                      borderRadius: 'var(--radius-sm)',
                                      padding: '18px 14px',
                                      textAlign: 'center',
                                      backgroundColor: 'var(--bg-app)',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: '6px'
                                    }}
                                  >
                                    <input
                                      ref={bulkCsvInputRef}
                                      type="file"
                                      accept=".csv,.txt,text/csv,application/vnd.ms-excel,text/plain"
                                      onClick={e => { e.target.value = ''; }}
                                      onChange={e => handleBulkFileUpload(e, activeSessionIdForLogs)}
                                      style={{ display: 'none' }}
                                    />
                                    <Upload size={22} style={{ color: 'var(--primary)', opacity: 0.8 }} />
                                    <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-title)' }}>
                                      {bulkCsvFileName || 'Click to Upload Attendance CSV'}
                                    </span>
                                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                      Accepts Reg No, Name, or both (with or without S/N)
                                    </span>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={e => {
                                        e.stopPropagation();
                                        bulkCsvInputRef.current?.click();
                                      }}
                                      style={{ marginTop: '4px', fontSize: '0.74rem' }}
                                    >
                                      <Upload size={13} />
                                      {bulkCsvFileName ? 'Choose Another CSV File' : 'Choose CSV File'}
                                    </button>
                                  </div>

                                  {/* Quick Copy/Paste */}
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <textarea
                                      className="form-input"
                                      rows={3}
                                      placeholder="Or paste Reg Numbers / Names (one per line):&#10;FUD/CSC/22/1001, Haruna Usman&#10;FUD/CSC/22/1002"
                                      value={bulkPastedText}
                                      onChange={e => setBulkPastedText(e.target.value)}
                                      style={{ width: '100%', resize: 'none', fontSize: '0.78rem', fontFamily: 'monospace', padding: '8px' }}
                                    />
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      onClick={() => parseBulkAttendanceText(bulkPastedText, activeSessionIdForLogs)}
                                      style={{ fontSize: '0.76rem' }}
                                    >
                                      Parse Pasted List
                                    </button>
                                  </div>
                                </div>

                                {bulkUploadError && (
                                  <div style={{
                                    padding: '10px 12px',
                                    backgroundColor: 'rgba(220, 38, 38, 0.08)',
                                    border: '1px solid rgba(220, 38, 38, 0.18)',
                                    color: 'var(--color-danger)',
                                    borderRadius: 'var(--radius-sm)',
                                    fontSize: '0.8rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    fontWeight: '600'
                                  }}>
                                    <AlertCircle size={15} />
                                    <span>{bulkUploadError}</span>
                                  </div>
                                )}

                                {/* Parsed Preview Table */}
                                {bulkParsedRows.length > 0 && (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.75rem', fontWeight: '700' }}>
                                        <span style={{ padding: '3px 8px', borderRadius: '10px', backgroundColor: 'rgba(22, 163, 74, 0.1)', color: 'var(--primary)' }}>
                                          {readyCount} Ready to Mark
                                        </span>
                                        {alreadyPresentCount > 0 && (
                                          <span style={{ padding: '3px 8px', borderRadius: '10px', backgroundColor: 'rgba(234, 88, 12, 0.1)', color: 'var(--color-warning)' }}>
                                            {alreadyPresentCount} Already Present
                                          </span>
                                        )}
                                        {unmatchedCount > 0 && (
                                          <span style={{ padding: '3px 8px', borderRadius: '10px', backgroundColor: 'rgba(220, 38, 38, 0.1)', color: 'var(--color-danger)' }}>
                                            {unmatchedCount} Not Found
                                          </span>
                                        )}
                                      </div>

                                      <div style={{ display: 'flex', gap: '8px' }}>
                                        <button
                                          type="button"
                                          className="btn btn-outline btn-sm"
                                          onClick={() => {
                                            setBulkParsedRows([]);
                                            setBulkCsvFileName('');
                                            setBulkUploadError('');
                                          }}
                                          style={{ fontSize: '0.75rem' }}
                                        >
                                          <X size={13} /> Clear
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          disabled={readyCount === 0 || isUploadingBulk}
                                          onClick={() => handleCommitBulkAttendance(activeSessionIdForLogs)}
                                          style={{ fontSize: '0.75rem' }}
                                        >
                                          <CheckCircle size={13} />
                                          {isUploadingBulk ? 'Saving...' : `Mark ${readyCount} Student(s) Present`}
                                        </button>
                                      </div>
                                    </div>

                                    <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                                      <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                                        <thead>
                                          <tr style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-app)' }}>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>CSV Entry</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>Matched Student</th>
                                            <th style={{ textAlign: 'center', padding: '8px' }}>Status</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {bulkParsedRows.map((row, idx) => (
                                            <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                                              <td style={{ padding: '7px 8px', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                                                {row.rawInput}
                                              </td>
                                              <td style={{ padding: '7px 8px' }}>
                                                {row.matchedStudent ? (
                                                  <div>
                                                    <span style={{ fontWeight: '700', color: 'var(--text-title)' }}>{row.matchedStudent.name}</span>
                                                    <span style={{ marginLeft: '6px', fontFamily: 'monospace', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                      ({row.matchedStudent.email})
                                                    </span>
                                                    {!row.isEnrolledInCourse && (
                                                      <span style={{ marginLeft: '6px', fontSize: '0.68rem', color: '#2563eb', fontWeight: '600' }}>
                                                        [Outside Course Roster]
                                                      </span>
                                                    )}
                                                  </div>
                                                ) : (
                                                  <span style={{ color: 'var(--color-danger)', fontStyle: 'italic' }}>No matching student account</span>
                                                )}
                                              </td>
                                              <td style={{ padding: '7px 8px', textAlign: 'center' }}>
                                                {row.status === 'ready' && (
                                                  <span style={{ padding: '2px 7px', borderRadius: '10px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: 'rgba(22, 163, 74, 0.1)', color: 'var(--primary)' }}>
                                                    Ready to Mark
                                                  </span>
                                                )}
                                                {row.status === 'already_present' && (
                                                  <span style={{ padding: '2px 7px', borderRadius: '10px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: 'rgba(234, 88, 12, 0.1)', color: 'var(--color-warning)' }}>
                                                    Already Present
                                                  </span>
                                                )}
                                                {row.status === 'duplicate' && (
                                                  <span style={{ padding: '2px 7px', borderRadius: '10px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: 'rgba(100, 116, 139, 0.12)', color: 'var(--text-muted)' }}>
                                                    Duplicate Row
                                                  </span>
                                                )}
                                                {row.status === 'unmatched' && (
                                                  <span style={{ padding: '2px 7px', borderRadius: '10px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: 'rgba(220, 38, 38, 0.1)', color: 'var(--color-danger)' }}>
                                                    Not Found (Skip)
                                                  </span>
                                                )}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      <div style={{ overflowX: 'auto' }}>
                        <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ borderBottom: '2px solid var(--border)' }}>
                              <th style={{ textAlign: 'left', padding: '10px' }}>Student Name</th>
                              <th style={{ textAlign: 'left', padding: '10px' }}>Reg Number</th>
                              <th style={{ textAlign: 'left', padding: '10px' }}>Timestamp</th>
                              <th style={{ textAlign: 'center', padding: '10px' }}>Location coordinates (GPS)</th>
                              <th style={{ textAlign: 'center', padding: '10px' }}>Logged IP Address</th>
                              {isLecturer && <th style={{ textAlign: 'center', padding: '10px' }}>Actions</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {records.map(r => (
                              <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                <td style={{ padding: '10px', fontWeight: 'bold' }}>{r.student_name || r.studentName}</td>
                                <td style={{ padding: '10px', fontSize: '0.85rem' }}>{r.reg_no || r.regNo}</td>
                                <td style={{ padding: '10px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  {formatDate(r.marked_at || r.markedAt)}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'center' }}>
                                  {((r.gps_lat || r.gpsLat) && (r.gps_lng || r.gpsLng)) ? (
                                    <a 
                                      href={`https://www.google.com/maps?q=${r.gps_lat || r.gpsLat},${r.gps_lng || r.gpsLng}`} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="badge badge-primary"
                                      style={{ 
                                        display: 'inline-flex', 
                                        alignItems: 'center', 
                                        gap: '4px', 
                                        fontSize: '0.7rem', 
                                        cursor: 'pointer',
                                        textDecoration: 'none'
                                      }}
                                    >
                                      <MapPin size={12} />
                                      {parseFloat(r.gps_lat || r.gpsLat).toFixed(4)}, {parseFloat(r.gps_lng || r.gpsLng).toFixed(4)}
                                    </a>
                                  ) : (
                                    <span style={{ 
                                      padding: '2px 8px', 
                                      borderRadius: '10px', 
                                      fontSize: '0.7rem', 
                                      backgroundColor: 'rgba(100, 116, 139, 0.1)', 
                                      color: 'var(--text-muted)' 
                                    }}>
                                      Location Bypassed
                                    </span>
                                  )}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'center', fontFamily: 'monospace', fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--primary)' }}>
                                  {r.ip_address || r.ipAddress || 'Unknown'}
                                </td>
                                {isLecturer && (
                                  <td style={{ padding: '10px', textAlign: 'center' }}>
                                    <button 
                                      onClick={() => {
                                        if (window.confirm(`Are you sure you want to remove attendance record for ${r.student_name || r.studentName}?`)) {
                                          onDeleteAttendanceRecord(r.id);
                                        }
                                      }}
                                      className="btn btn-sm"
                                      style={{ 
                                        backgroundColor: 'transparent', 
                                        border: 'none', 
                                        color: 'var(--color-danger)', 
                                        cursor: 'pointer',
                                        padding: '4px'
                                      }}
                                      title="Delete Record"
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}

                            {records.length === 0 && (
                              <tr>
                                <td colSpan={isLecturer ? 6 : 5} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                                  No student has marked attendance for this session yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })() : (
                  <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
                    Select an attendance session from the left column to audit student check-in details.
                  </div>
                )}
              </>
            ) : (() => {
              // AGGREGATED VIEW: CUMULATIVE MATRIX
              const currentCourse = courses.find(c => c.id === selectedCourseId);
              const courseCode = currentCourse ? currentCourse.code : 'Course';
              const courseSessions = attendanceSessions.filter(s => s.course_id === selectedCourseId || s.courseId === selectedCourseId);
              const sortedSessions = [...courseSessions].sort((a, b) => new Date(a.created_at || a.createdAt || 0) - new Date(b.created_at || b.createdAt || 0));
              
              const enrolledStudentsList = users.filter(u => {
                if (u.role !== 'student') return false;
                return enrollments.some(e => 
                  e.studentId === u.id && 
                  (e.courseId === selectedCourseId || e.course_id === selectedCourseId)
                );
              });

              const filteredStudents = enrolledStudentsList.filter(student => {
                if (!cumulativeSearchQuery.trim()) return true;
                const query = cumulativeSearchQuery.toLowerCase();
                return (
                  student.name.toLowerCase().includes(query) || 
                  student.email.toLowerCase().includes(query)
                );
              });

              return (
                <>
                  <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '14px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h3 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-title)' }}>
                        Cumulative Attendance Matrix ({courseCode})
                      </h3>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                        Showing aggregated student attendance logs across all {sortedSessions.length} sessions.
                      </p>
                    </div>

                    {sortedSessions.length > 0 && enrolledStudentsList.length > 0 && (
                      <button
                        onClick={() => handleExportCumulativeCSV(sortedSessions, enrolledStudentsList)}
                        style={{ 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          gap: '6px', 
                          height: '32px', 
                          padding: '0 12px', 
                          fontSize: '0.75rem', 
                          backgroundColor: '#107c41', 
                          color: 'white', 
                          border: 'none', 
                          borderRadius: 'var(--radius-sm)', 
                          cursor: 'pointer',
                          fontWeight: 'bold',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={e => e.target.style.backgroundColor = '#0b592e'}
                        onMouseLeave={e => e.target.style.backgroundColor = '#107c41'}
                      >
                        <UserCheck size={14} />
                        Export Cumulative (.csv)
                      </button>
                    )}
                  </div>

                  {/* Search Bar Input */}
                  {enrolledStudentsList.length > 0 && (
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px', maxWidth: '380px', position: 'relative' }}>
                      <input 
                        type="text"
                        className="form-input"
                        placeholder="Search by student name or matric number..."
                        value={cumulativeSearchQuery}
                        onChange={e => setCumulativeSearchQuery(e.target.value)}
                        style={{ height: '36px', fontSize: '0.85rem', paddingRight: '32px', margin: 0 }}
                      />
                      {cumulativeSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setCumulativeSearchQuery('')}
                          style={{
                            position: 'absolute',
                            right: '10px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--text-muted)'
                          }}
                        >
                          <XCircle size={16} />
                        </button>
                      )}
                    </div>
                  )}

                  {sortedSessions.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      No attendance sessions have been created for this course yet.
                    </div>
                  ) : enrolledStudentsList.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      No students are currently enrolled in this course.
                    </div>
                  ) : filteredStudents.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      No students match "{cumulativeSearchQuery}".
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-card)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ backgroundColor: 'rgba(10, 92, 54, 0.04)', borderBottom: '1px solid var(--border)' }}>
                            <th style={{ padding: '12px', fontWeight: '800', color: 'var(--text-title)', minWidth: '150px' }}>Student Name</th>
                            <th style={{ padding: '12px', fontWeight: '800', color: 'var(--text-title)', minWidth: '120px' }}>Reg Number</th>
                            {sortedSessions.map(s => (
                              <th key={s.id} style={{ padding: '12px', fontWeight: '800', color: 'var(--text-title)', textAlign: 'center', minWidth: '100px' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                  <span style={{ fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }} title={s.title}>
                                    {s.title}
                                  </span>
                                  <span style={{ fontSize: '0.65rem', fontWeight: 'normal', color: 'var(--text-muted)' }}>
                                    {new Date(s.created_at || s.createdAt).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}
                                  </span>
                                </div>
                              </th>
                            ))}
                            <th style={{ padding: '12px', fontWeight: '800', color: 'var(--text-title)', textAlign: 'center', minWidth: '90px' }}>Overall %</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStudents.map(student => {
                            let presentCount = 0;
                            return (
                              <tr key={student.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background-color 0.2s' }}>
                                <td style={{ padding: '12px', fontWeight: 'bold', color: 'var(--text-title)' }}>{student.name}</td>
                                <td style={{ padding: '12px', color: 'var(--text-muted)' }}>{student.email}</td>
                                {sortedSessions.map(session => {
                                  const isPresent = attendanceRecords.some(r => 
                                    (r.session_id === session.id || r.sessionId === session.id) && 
                                    (r.student_id === student.id || r.studentId === student.id)
                                  );
                                  if (isPresent) presentCount++;
                                  return (
                                    <td key={session.id} style={{ padding: '12px', textAlign: 'center' }}>
                                      {isPresent ? (
                                        <span style={{ color: 'var(--color-success)', fontWeight: 'bold', fontSize: '0.95rem' }}>✅</span>
                                      ) : (
                                        <span style={{ color: 'var(--color-danger)', fontWeight: 'bold', fontSize: '0.95rem' }}>❌</span>
                                      )}
                                    </td>
                                  );
                                })}
                                <td style={{ padding: '12px', textAlign: 'center', fontWeight: 'bold' }}>
                                  {sortedSessions.length > 0 ? (
                                    <span style={{
                                      color: (presentCount / sortedSessions.length) >= 0.75 ? 'var(--color-success)' : 'var(--color-warning)'
                                    }}>
                                      {((presentCount / sortedSessions.length) * 100).toFixed(0)}%
                                    </span>
                                  ) : '0%'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* ==================== STUDENT VIEW ==================== */}
        {!isLecturer && (() => {
          const visibleSessionList = attendanceSessions.filter(s => {
            const isActive = s.is_active !== false && s.isActive !== false;
            // Only show active sessions
            if (!isActive) return false;
            // Enrolled courses check
            return courses.some(c => c.id === s.course_id || c.id === s.courseId);
          });

          return (
            <div className="card" style={{ padding: '24px' }}>
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800' }}>Active Registers for Your Courses</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                  If your lecturer has initiated attendance for your current class, click present. You must authorize geolocation requests to confirm presence.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {visibleSessionList.map(session => {
                  const course = courses.find(c => c.id === session.course_id || c.id === session.courseId);
                  
                  // Check if student has already marked attendance for this session
                  const alreadyMarked = attendanceRecords.some(r => 
                    (r.session_id === session.id || r.sessionId === session.id) && 
                    (r.student_id === user.id || r.studentId === user.id)
                  );

                  return (
                    <div key={session.id} style={{
                      padding: '20px',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--bg-app)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '20px'
                    }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <span className="badge badge-primary">{course ? course.code : 'General'}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} />
                            Opened {formatDate(session.created_at)}
                          </span>
                        </div>
                        <h4 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-title)', margin: 0 }}>
                          {session.title}
                        </h4>
                      </div>

                      <div>
                        {alreadyMarked ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', fontWeight: 'bold', fontSize: '0.9rem' }}>
                            <CheckCircle size={18} />
                            <span>Present Marked</span>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => handleMarkPresent(session)}
                              disabled={isGettingLocation}
                              className="btn btn-primary"
                              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                              {isGettingLocation ? 'Acquiring GPS...' : 'Mark Present'}
                              <UserCheck size={16} />
                            </button>
                            
                            {/* Geolocation permissions warning banner */}
                            {gpsError && (
                              <div style={{ display: 'flex', gap: '4px', alignItems: 'center', color: 'var(--color-danger)', fontSize: '0.7rem' }}>
                                <ShieldAlert size={12} />
                                <span>GPS blocked or failed.</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                    </div>
                  );
                })}

                {visibleSessionList.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
                    <XCircle size={40} style={{ margin: '0 auto 12px', opacity: 0.6 }} />
                    <h4 style={{ fontSize: '1rem', marginBottom: '4px' }}>No Active Registers</h4>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>There are no active attendance sessions open for your enrolled classes at this moment.</p>
                  </div>
                )}

                {/* Manual GPS fallback modal or block */}
                {manualGpsInput && !isGettingLocation && (
                  <div className="card" style={{
                    padding: '16px',
                    backgroundColor: 'rgba(234, 88, 12, 0.05)',
                    border: '1px solid rgba(234, 88, 12, 0.15)',
                    borderRadius: 'var(--radius-sm)',
                    marginTop: '16px'
                  }}>
                    <h5 style={{ margin: '0 0 6px 0', fontSize: '0.85rem', color: 'var(--color-warning)', fontWeight: 'bold' }}>
                      ⚠️ Geolocation Access Required
                    </h5>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 12px 0', lineHeight: '1.4' }}>
                      We could not fetch your coordinates automatically ({gpsError}). Please fill your coordinates manually if permitted by your lecturer, or skip location verification.
                    </p>
                    
                    {visibleSessionList.map(s => {
                      const marked = attendanceRecords.some(r => 
                        (r.session_id === s.id || r.sessionId === s.id) && 
                        (r.student_id === user.id || r.studentId === user.id)
                      );
                      if (marked) return null;

                      return (
                        <form key={s.id} onSubmit={(e) => handleManualSubmit(e, s.id)} style={{ display: 'flex', gap: '10px', alignItems: 'end', flexWrap: 'wrap' }}>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label" style={{ fontSize: '0.65rem' }}>Latitude</label>
                            <input 
                              type="number" 
                              step="0.000001" 
                              className="form-input form-input-sm" 
                              placeholder="e.g. 11.7013" 
                              value={manualLat}
                              onChange={e => setManualLat(e.target.value)}
                              style={{ width: '120px', height: '32px', fontSize: '0.75rem' }}
                            />
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label" style={{ fontSize: '0.65rem' }}>Longitude</label>
                            <input 
                              type="number" 
                              step="0.000001" 
                              className="form-input form-input-sm" 
                              placeholder="e.g. 9.3301" 
                              value={manualLng}
                              onChange={e => setManualLng(e.target.value)}
                              style={{ width: '120px', height: '32px', fontSize: '0.75rem' }}
                            />
                          </div>
                          <button type="submit" className="btn btn-outline btn-sm" style={{ height: '32px', fontSize: '0.75rem' }}>
                            Submit Coordinates
                          </button>
                          <button 
                            type="button" 
                            onClick={() => submitAttendance(s.id, null, null)}
                            className="btn btn-outline btn-sm" 
                            style={{ height: '32px', fontSize: '0.75rem', color: 'var(--text-muted)', borderColor: 'var(--border)' }}
                          >
                            Skip Location & Submit
                          </button>
                        </form>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      </div>
    </div>
  );
}
