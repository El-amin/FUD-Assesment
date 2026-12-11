import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Upload, 
  FileSpreadsheet, 
  Clipboard, 
  UserCheck, 
  AlertCircle, 
  Sparkles,
  CheckCircle,
  HelpCircle,
  Users,
  Search,
  Edit2,
  Trash2,
  Save,
  X,
  ArrowLeftRight,
  AlertTriangle
} from 'lucide-react';

export default function ClassRosterManager({ 
  users = [], 
  courses = [], 
  enrollments = [],
  activeCourseId = '',
  onImportStudents,
  onUpdateStudent,
  onDropStudents
}) {
  const csvInputRef = useRef(null);
  const [csvFile, setCsvFile] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [parsedStudents, setParsedStudents] = useState([]);
  const [targetCourseId, setTargetCourseId] = useState(activeCourseId || courses[0]?.id || '');
  
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewFilter, setPreviewFilter] = useState('unenrolled'); // 'unenrolled' | 'all'

  // Enrolled roster management state
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterSort, setRosterSort] = useState('recent'); // 'recent' | 'regno' | 'name'
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', email: '', department: '', level: '' });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Drop confirmation modal state
  const [dropModal, setDropModal] = useState(null); // { mode: 'single' | 'selected' | 'all', studentIds: [], label: '' }
  const [deleteOrphans, setDeleteOrphans] = useState(true);
  const [isDropping, setIsDropping] = useState(false);

  // Keep targetCourseId valid when courses or activeCourseId changes
  useEffect(() => {
    if (activeCourseId && courses.some(c => c.id === activeCourseId)) {
      setTargetCourseId(activeCourseId);
    } else if ((!targetCourseId || !courses.some(c => c.id === targetCourseId)) && courses.length > 0) {
      setTargetCourseId(courses[0].id);
    }
  }, [activeCourseId, courses]);

  // Reset selections when switching target course
  useEffect(() => {
    setSelectedStudentIds([]);
    setEditingStudentId(null);
  }, [targetCourseId]);

  const targetCourse = useMemo(
    () => courses.find(c => c.id === targetCourseId) || null,
    [courses, targetCourseId]
  );

  // Compute enrolled students for targetCourseId
  const courseEnrollments = useMemo(() => {
    if (!targetCourseId) return [];
    return enrollments.filter(e => (e.course_id === targetCourseId || e.courseId === targetCourseId));
  }, [enrollments, targetCourseId]);

  const enrolledStudentIdSet = useMemo(() => {
    return new Set(courseEnrollments.map(e => e.student_id || e.studentId));
  }, [courseEnrollments]);

  const enrolledStudents = useMemo(() => {
    const enrollmentTimeMap = new Map();
    courseEnrollments.forEach((e, idx) => {
      const sid = e.student_id || e.studentId;
      enrollmentTimeMap.set(sid, {
        enrolledAt: e.enrolled_at || e.enrolledAt || '',
        order: idx
      });
    });

    const list = users
      .filter(u => u.role === 'student' && enrolledStudentIdSet.has(u.id))
      .map(u => ({
        ...u,
        _enrolledAt: enrollmentTimeMap.get(u.id)?.enrolledAt || '',
        _order: enrollmentTimeMap.get(u.id)?.order ?? 0
      }));

    const q = rosterSearch.trim().toLowerCase();
    const filtered = q
      ? list.filter(s =>
          (s.name || '').toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q) ||
          (s.department || '').toLowerCase().includes(q)
        )
      : list;

    return [...filtered].sort((a, b) => {
      if (rosterSort === 'regno') {
        return (a.email || '').localeCompare(b.email || '', undefined, { numeric: true, sensitivity: 'base' });
      }
      if (rosterSort === 'name') {
        return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
      }
      // 'recent': newest enrollments first
      const timeA = a._enrolledAt ? new Date(a._enrolledAt).getTime() : 0;
      const timeB = b._enrolledAt ? new Date(b._enrolledAt).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return b._order - a._order;
    });
  }, [users, courseEnrollments, enrolledStudentIdSet, rosterSearch, rosterSort]);

  // Handle parsing initials from name
  const getInitials = (name) => {
    if (!name) return 'ST';
    return name
      .split(' ')
      .filter(Boolean)
      .map(n => n[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ST';
  };

  // CSV/Text Row Parser - Header-aware & handles variable column ordering, title rows & serial numbers
  const parseRows = (text) => {
    const cleanText = String(text || '').replace(/^\uFEFF/, '');
    const lines = cleanText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const result = [];
    let lineNum = 0;

    // Detect delimiter (tab, semicolon, or comma) from the first few non-empty lines
    const nonEmptyLines = lines.map(l => l.trim()).filter(Boolean);
    const sampleLine = nonEmptyLines.find(l => l.includes(',') || l.includes('\t') || l.includes(';')) || nonEmptyLines[0] || '';
    const usesTabs = sampleLine.includes('\t') && !sampleLine.includes(',');
    const usesSemicolon = !usesTabs && sampleLine.includes(';') && !sampleLine.includes(',');

    // Helper to split CSV, TSV, or semicolon lines correctly respecting quotes
    const splitLine = (line) => {
      if (usesTabs) {
        return line.split('\t').map(p => p.trim().replace(/^"|"$/g, '').trim());
      }
      if (usesSemicolon) {
        return line.split(/;(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(p => {
          let clean = p.trim();
          if (clean.startsWith('"') && clean.endsWith('"')) {
            clean = clean.substring(1, clean.length - 1).trim();
          }
          return clean;
        });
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
      // Contains slash or dash with digits, or alphanumeric code with digits (e.g., FCP/CSC/24/1001, CSC22001)
      return (/[/-]/.test(s) && /\d/.test(s)) || (/^[A-Za-z0-9/_-]+$/.test(s) && /\d{2,}/.test(s));
    };

    const isPureSerial = (str) => {
      if (!str) return false;
      const s = str.trim().toLowerCase();
      return /^\d+\.?$/.test(s) || s === 's/n' || s === 'sn' || s === 's/no' || s === 'no' || s === 'no.';
    };

    // Header mapping if detected
    let headerMap = null;

    for (let line of lines) {
      lineNum++;
      const cleanLine = line.trim();
      if (!cleanLine) continue;

      const parts = splitLine(cleanLine);
      const nonEmptyParts = parts.filter(p => p.trim() !== '');

      // Skip blank-padded rows, title/banner rows, or footer summary rows with < 2 non-empty values
      if (nonEmptyParts.length < 2) {
        continue;
      }
      
      // Determine if this is a header row
      const isHeader = parts.some(p => {
        const lp = p.toLowerCase().replace(/[^a-z0-9\s/_-]/g, '').replace(/\s+/g, ' ').trim();
        return lp === 'regno' ||
               lp === 'reg no' ||
               lp === 'reg_no' ||
               lp === 'registration number' ||
               lp === 'registration no' ||
               lp === 'fullname' ||
               lp === 'full name' ||
               lp === 'full_name' ||
               lp === 'department' ||
               lp === 'level' ||
               lp === 'name' || 
               lp === 'names' ||
               lp === 'student name' || 
               lp === 'student_name' ||
               lp === 'first name' ||
               lp === 'last name' ||
               lp === 'surname' ||
               lp.includes('matric') || 
               lp === 's/n' || 
               lp === 's/no' ||
               lp === 'sn';
      });

      if (isHeader) {
        const map = { regNo: -1, name: -1, firstName: -1, lastName: -1, dept: -1, lvl: -1 };
        parts.forEach((p, idx) => {
          const lp = p.toLowerCase().replace(/[^a-z0-9\s/_-]/g, '').replace(/\s+/g, ' ').trim();
          if (map.regNo === -1 && (lp === 'regno' || lp === 'reg no' || lp === 'reg_no' || lp.includes('reg') || lp.includes('matric') || lp === 'student id' || lp === 'student_id')) {
            map.regNo = idx;
          } else if (map.firstName === -1 && (lp === 'first name' || lp === 'firstname' || lp === 'first_name' || lp === 'other names' || lp === 'othernames')) {
            map.firstName = idx;
          } else if (map.lastName === -1 && (lp === 'last name' || lp === 'lastname' || lp === 'last_name' || lp === 'surname')) {
            map.lastName = idx;
          } else if (map.name === -1 && (lp === 'fullname' || lp === 'full name' || lp === 'full_name' || lp === 'name' || lp === 'names' || lp === 'student name' || lp === 'student_name')) {
            map.name = idx;
          } else if (map.dept === -1 && (lp === 'department' || lp === 'dept' || lp === 'programme' || lp === 'program')) {
            map.dept = idx;
          } else if (map.lvl === -1 && (lp === 'level' || lp === 'lvl' || lp === 'year')) {
            map.lvl = idx;
          }
        });
        if (map.regNo !== -1 || map.name !== -1 || (map.firstName !== -1 && map.lastName !== -1)) {
          headerMap = map;
        }
        continue;
      }

      let regNo = '';
      let name = '';
      let dept = '';
      let lvl = '';

      if (headerMap) {
        regNo = headerMap.regNo !== -1 ? (parts[headerMap.regNo] || '') : '';
        if (headerMap.name !== -1) {
          name = parts[headerMap.name] || '';
        } else if (headerMap.firstName !== -1 || headerMap.lastName !== -1) {
          const ln = headerMap.lastName !== -1 ? (parts[headerMap.lastName] || '') : '';
          const fn = headerMap.firstName !== -1 ? (parts[headerMap.firstName] || '') : '';
          name = [ln, fn].filter(Boolean).join(' ').trim();
        }
        dept = headerMap.dept !== -1 ? (parts[headerMap.dept] || '') : '';
        lvl = headerMap.lvl !== -1 ? (parts[headerMap.lvl] || '') : '';
      } else {
        // Headerless smart detection: use non-empty cells so leading/trailing blank columns don't break detection
        let activeParts = [...nonEmptyParts];
        if (activeParts.length >= 3 && isPureSerial(activeParts[0])) {
          activeParts.shift(); // Remove leading serial number column
        }

        if (activeParts.length < 2) {
          continue; // Skip incomplete rows silently
        }

        // Auto-detect regNo vs name in the first two columns
        if (looksLikeRegNo(activeParts[0]) && !looksLikeRegNo(activeParts[1])) {
          regNo = activeParts[0];
          name = activeParts[1];
        } else if (!looksLikeRegNo(activeParts[0]) && looksLikeRegNo(activeParts[1])) {
          name = activeParts[0];
          regNo = activeParts[1];
        } else {
          // Default fallback: if 4+ cols assume REGNO, NAME, DEPT, LEVEL; else NAME, REGNO
          if (activeParts.length >= 4) {
            regNo = activeParts[0];
            name = activeParts[1];
          } else {
            name = activeParts[0];
            regNo = activeParts[1];
          }
        }

        if (activeParts.length >= 3) dept = activeParts[2] || '';
        if (activeParts.length >= 4) lvl = activeParts[3] || '';
      }

      // Clean leading serial number prefix from name only (never corrupt regNo digits!)
      name = name.replace(/^\d+[\s.-]+/, '').trim();
      regNo = regNo.trim();

      // Skip rows where either name or regNo is missing (e.g., stray header/footer rows)
      if (!name || !regNo) {
        continue;
      }

      const email = regNo;
      const existingUser = users.find(
        u => (u.email || '').toLowerCase().trim() === email.toLowerCase().trim()
      );
      const generatedId = existingUser
        ? existingUser.id
        : `student_${regNo.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      const isExistingUser = Boolean(existingUser || users.some(u => u.id === generatedId));
      const isAlreadyEnrolled = enrolledStudentIdSet.has(generatedId);

      const parsedLvl = lvl ? parseInt(String(lvl).replace(/[^0-9]/g, ''), 10) : null;

      result.push({
        id: generatedId,
        name: name,
        email: email,
        role: 'student',
        avatar: getInitials(name),
        password: email,
        is_first_login: true,
        isExisting: isExistingUser,
        isAlreadyEnrolled: isAlreadyEnrolled,
        regNo: regNo,
        department: dept || null,
        level: Number.isFinite(parsedLvl) ? parsedLvl : null
      });
    }

    if (result.length === 0) {
      throw new Error('No students detected. Please check your data.');
    }

    return result;
  };

  // Swap RegNo and Name in preview (handy if a headerless CSV had swapped columns)
  const handleSwapPreviewColumns = () => {
    setParsedStudents(prev => prev.map(s => {
      const newRegNo = s.name;
      const newName = s.regNo;
      const existingUser = users.find(
        u => (u.email || '').toLowerCase().trim() === newRegNo.toLowerCase().trim()
      );
      const newId = existingUser
        ? existingUser.id
        : `student_${newRegNo.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      const isExistingUser = Boolean(existingUser || users.some(u => u.id === newId));
      const isAlreadyEnrolled = enrolledStudentIdSet.has(newId);

      return {
        ...s,
        id: newId,
        regNo: newRegNo,
        email: newRegNo,
        password: newRegNo,
        name: newName,
        avatar: getInitials(newName),
        isExisting: isExistingUser,
        isAlreadyEnrolled
      };
    }));
  };

  // CSV File reader
  const handleFileUpload = (e) => {
    setErrorMsg('');
    setSuccessMsg('');
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    setCsvFile(file);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target.result;
        const parsed = parseRows(text);
        setParsedStudents(parsed);
      } catch (err) {
        setErrorMsg(err.message);
        setParsedStudents([]);
        setCsvFile(null);
      }
    };
    reader.onerror = () => {
      setErrorMsg('Failed to read the selected CSV file. Please try again.');
      setParsedStudents([]);
      setCsvFile(null);
    };
    reader.readAsText(file);
  };

  // Paste Text Parser
  const handleParsePasted = () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!pastedText.trim()) {
      setErrorMsg('Please paste student list details first.');
      return;
    }

    try {
      const parsed = parseRows(pastedText);
      setParsedStudents(parsed);
    } catch (err) {
      setErrorMsg(err.message);
      setParsedStudents([]);
    }
  };

  // Live evaluation of parsed students against current users & selected course enrollments
  const evaluatedParsedStudents = useMemo(() => {
    const normReg = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').trim();
    const userByReg = new Map();
    const userById = new Map();
    users.forEach(u => {
      if (u.email) userByReg.set(normReg(u.email), u);
      if (u.id) userById.set(u.id, u);
    });

    const seenInFile = new Set();
    return parsedStudents.map(s => {
      const rKey = normReg(s.regNo);
      const fallbackId = `student_${s.regNo.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      const existingUser = userByReg.get(rKey) || userById.get(fallbackId) || userById.get(s.id) || null;
      const resolvedId = existingUser ? existingUser.id : fallbackId;
      const isExisting = Boolean(existingUser);
      const isAlreadyEnrolled = enrolledStudentIdSet.has(resolvedId);
      const isDuplicateInCsv = seenInFile.has(rKey);
      if (rKey) seenInFile.add(rKey);

      return {
        ...s,
        id: resolvedId,
        isExisting,
        isAlreadyEnrolled,
        isDuplicateInCsv
      };
    });
  }, [parsedStudents, users, enrolledStudentIdSet]);

  const previewCounts = useMemo(() => {
    const newCount = evaluatedParsedStudents.filter(s => !s.isDuplicateInCsv && !s.isExisting && !s.isAlreadyEnrolled).length;
    const existingToEnrollCount = evaluatedParsedStudents.filter(s => !s.isDuplicateInCsv && s.isExisting && !s.isAlreadyEnrolled).length;
    const alreadyEnrolledCount = evaluatedParsedStudents.filter(s => !s.isDuplicateInCsv && s.isAlreadyEnrolled).length;
    const duplicateCount = evaluatedParsedStudents.filter(s => s.isDuplicateInCsv).length;
    return {
      newCount,
      existingToEnrollCount,
      toEnrollCount: newCount + existingToEnrollCount,
      alreadyEnrolledCount,
      duplicateCount
    };
  }, [evaluatedParsedStudents]);

  // Import Submission (picks ONLY students not yet enrolled in targetCourseId)
  const handleCommitImport = async () => {
    setErrorMsg('');
    setSuccessMsg('');

    if (!targetCourseId) {
      setErrorMsg('Please select a target course first.');
      return;
    }

    const newStudents = evaluatedParsedStudents.filter(s => !s.isDuplicateInCsv && !s.isExisting && !s.isAlreadyEnrolled);
    const existingToEnroll = evaluatedParsedStudents.filter(s => !s.isDuplicateInCsv && s.isExisting && !s.isAlreadyEnrolled);
    
    if (newStudents.length === 0 && existingToEnroll.length === 0) {
      setErrorMsg('All students in this file are already enrolled in the selected course.');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanImportData = newStudents.map(s => ({
        id: s.id,
        name: s.name,
        email: s.email,
        role: s.role,
        avatar: s.avatar,
        password: s.password,
        is_first_login: s.is_first_login,
        department: s.department,
        level: s.level
      }));

      await onImportStudents(
        cleanImportData,
        targetCourseId,
        existingToEnroll.map(s => s.id)
      );
      
      const totalEnrolled = cleanImportData.length + existingToEnroll.length;
      const skipped = previewCounts.alreadyEnrolledCount;
      setSuccessMsg(
        `Successfully enrolled ${totalEnrolled} unenrolled student(s) into ${targetCourse ? targetCourse.code : 'the selected course'} (${cleanImportData.length} new account(s), ${existingToEnroll.length} existing account(s); ${skipped} already enrolled skipped).`
      );
      setParsedStudents([]);
      setPastedText('');
      setCsvFile(null);
    } catch (err) {
      setErrorMsg(err.message || 'Import failed. Check database logs.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Enrolled roster selection handlers
  const toggleSelectStudent = (studentId) => {
    setSelectedStudentIds(prev =>
      prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
    );
  };

  const allVisibleSelected =
    enrolledStudents.length > 0 &&
    enrolledStudents.every(s => selectedStudentIds.includes(s.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(enrolledStudents.map(s => s.id));
      setSelectedStudentIds(prev => prev.filter(id => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedStudentIds, ...enrolledStudents.map(s => s.id)]);
      setSelectedStudentIds(Array.from(merged));
    }
  };

  // Inline Edit handlers
  const startEditingStudent = (student) => {
    setEditingStudentId(student.id);
    setEditForm({
      name: student.name || '',
      email: student.email || '',
      department: student.department || '',
      level: student.level ? String(student.level) : ''
    });
    setErrorMsg('');
    setSuccessMsg('');
  };

  const cancelEditingStudent = () => {
    setEditingStudentId(null);
    setEditForm({ name: '', email: '', department: '', level: '' });
  };

  const saveEditingStudent = async (student) => {
    const cleanName = editForm.name.trim();
    const cleanRegNo = editForm.email.trim();
    if (!cleanName || !cleanRegNo) {
      setErrorMsg('Both Full Name and Registration Number are required.');
      return;
    }

    const parsedLvl = editForm.level.trim() ? parseInt(editForm.level.trim(), 10) : null;
    const updatedFields = {
      name: cleanName,
      email: cleanRegNo,
      avatar: getInitials(cleanName),
      department: editForm.department.trim() || null,
      level: Number.isFinite(parsedLvl) ? parsedLvl : null
    };

    // If student hasn't changed their default password yet, keep default password synced with new Reg No
    if (student.is_first_login && student.password === student.email && cleanRegNo !== student.email) {
      updatedFields.password = cleanRegNo;
    }

    setIsSavingEdit(true);
    try {
      const ok = await onUpdateStudent(student.id, updatedFields);
      if (ok) {
        setEditingStudentId(null);
        setSuccessMsg(`Updated details for ${cleanName} (${cleanRegNo}).`);
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Drop confirmation handler
  const handleConfirmDrop = async () => {
    if (!dropModal || !targetCourseId || !onDropStudents) return;
    setIsDropping(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const ok = await onDropStudents(targetCourseId, dropModal.studentIds, deleteOrphans);
      if (ok) {
        const droppedSet = new Set(dropModal.studentIds);
        setSelectedStudentIds(prev => prev.filter(id => !droppedSet.has(id)));
        setSuccessMsg(
          `Successfully dropped ${dropModal.studentIds.length} student(s) from ${targetCourse ? targetCourse.code : 'the course'}. You can now upload a corrected CSV list.`
        );
        setDropModal(null);
      }
    } finally {
      setIsDropping(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Introduction Card */}
      <div className="card" style={{ padding: '24px', background: 'linear-gradient(135deg, rgba(10, 92, 54, 0.03) 0%, rgba(223, 177, 25, 0.03) 100%)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
          <div style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '10px', borderRadius: 'var(--radius-md)' }}>
            <FileSpreadsheet size={24} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-title)', marginBottom: '6px' }}>
              Class Roster &amp; Bulk Student Manager
            </h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
              Upload student class lists in bulk, or view, edit, and drop enrolled students from any course.
            </p>
          </div>
        </div>
      </div>

      {/* Target Course selector */}
      <div className="card" style={{ padding: '20px', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 300px' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-title)' }}>
            Select Target Course:
          </span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Bulk imports, edits, and roster drops below apply to this course.
          </span>
          <select 
            className="form-select" 
            value={targetCourseId} 
            onChange={e => setTargetCourseId(e.target.value)}
            style={{ maxWidth: '420px', marginTop: '4px' }}
          >
            {courses.map(course => (
              <option key={course.id} value={course.id}>{course.code} - {course.name}</option>
            ))}
          </select>
        </div>

        <div style={{
          padding: '12px 18px',
          backgroundColor: 'var(--bg-app)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <Users size={20} style={{ color: 'var(--primary)' }} />
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '600' }}>Currently Enrolled</div>
            <div style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-title)' }}>
              {enrolledStudentIdSet.size} Student{enrolledStudentIdSet.size === 1 ? '' : 's'}
            </div>
          </div>
        </div>
      </div>

      {/* Feedback messages */}
      {errorMsg && (
        <div style={{
          padding: '12px 16px',
          backgroundColor: 'rgba(220, 38, 38, 0.08)',
          border: '1px solid rgba(220, 38, 38, 0.15)',
          color: 'var(--color-danger)',
          borderRadius: 'var(--radius-md)',
          fontSize: '0.85rem',
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
          fontWeight: '600'
        }}>
          <AlertCircle size={18} />
          <span>Error: {errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div style={{
          padding: '12px 16px',
          backgroundColor: 'rgba(22, 163, 74, 0.08)',
          border: '1px solid rgba(22, 163, 74, 0.15)',
          color: 'var(--primary)',
          borderRadius: 'var(--radius-md)',
          fontSize: '0.85rem',
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
          fontWeight: '600'
        }}>
          <CheckCircle size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Upload/Paste Form Split Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px' }}>
        
        {/* Left Side: File Upload */}
        <div className="card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', color: 'var(--primary)' }}>
              <Upload size={18} />
              <h3 style={{ fontSize: '0.95rem', fontWeight: '800', margin: 0 }}>Option 1: Upload CSV Roster File</h3>
            </div>
            
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '16px', lineHeight: '1.4' }}>
              Upload a `.csv` file exported from Excel or your Registry. Header columns (e.g. `REGNO`, `FULLNAME`, `DEPARTMENT`, `LEVEL`) are detected automatically in any order.
            </p>
            
            {/* Custom File Upload Area */}
            <input 
              ref={csvInputRef}
              type="file" 
              accept=".csv,.txt,text/csv,application/vnd.ms-excel,text/plain"
              onClick={e => { e.target.value = ''; }}
              onChange={handleFileUpload}
              style={{ display: 'none' }}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => csvInputRef.current?.click()}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  csvInputRef.current?.click();
                }
              }}
              style={{
                border: '2px dashed var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: '26px 20px',
                textAlign: 'center',
                backgroundColor: 'var(--bg-app)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <FileSpreadsheet size={32} style={{ color: 'var(--primary)', opacity: 0.7 }} />
              <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-title)' }}>
                {csvFile ? csvFile.name : 'Select Class Roster CSV File'}
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>
                Supports .csv files (with or without S/N column)
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={e => {
                  e.stopPropagation();
                  csvInputRef.current?.click();
                }}
                style={{ marginTop: '6px' }}
              >
                <Upload size={14} />
                {csvFile ? 'Choose Another CSV File' : 'Choose CSV File'}
              </button>
            </div>
          </div>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '16px', display: 'flex', gap: '4px', alignItems: 'center' }}>
            <HelpCircle size={14} />
            <span>Auto-detects columns: <code>REGNO, FULLNAME, DEPARTMENT, LEVEL</code></span>
          </div>
        </div>

        {/* Right Side: Paste Text */}
        <div className="card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', color: 'var(--primary)' }}>
              <Clipboard size={18} />
              <h3 style={{ fontSize: '0.95rem', fontWeight: '800', margin: 0 }}>Option 2: Copy &amp; Paste Student List</h3>
            </div>
            
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: '1.4' }}>
              Paste comma-separated or Excel tab-separated student names and registration numbers below. Put each student on a separate line.
            </p>

            <textarea 
              className="form-input"
              rows={4}
              placeholder="e.g.&#10;FUD/CSC/22/1001, Haruna Usman&#10;FUD/CSC/22/1002, Aisha Bello"
              value={pastedText}
              onChange={e => setPastedText(e.target.value)}
              style={{ width: '100%', resize: 'none', fontSize: '0.85rem', fontFamily: 'monospace', padding: '10px' }}
            />
          </div>

          <button 
            type="button" 
            className="btn btn-outline btn-sm"
            onClick={handleParsePasted}
            style={{ width: '100%', marginTop: '14px' }}
          >
            Parse Pasted Student List
          </button>
        </div>

      </div>

      {/* Parse Roster Preview */}
      {evaluatedParsedStudents.length > 0 && (() => {
        const displayedPreviewRows = previewFilter === 'unenrolled'
          ? evaluatedParsedStudents.filter(s => !s.isDuplicateInCsv && !s.isAlreadyEnrolled)
          : evaluatedParsedStudents;

        return (
          <div className="card" style={{ padding: '24px', border: '2px solid var(--primary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
                <UserCheck size={20} />
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: '800', margin: 0 }}>
                    Parsed Student List Preview ({evaluatedParsedStudents.length} total in file)
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Already enrolled students in {targetCourse ? targetCourse.code : 'this course'} are automatically skipped.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleSwapPreviewColumns}
                  title="Swap Registration Number and Name columns if they appear reversed"
                >
                  <ArrowLeftRight size={14} />
                  Swap Reg No &amp; Name
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => { setParsedStudents([]); setCsvFile(null); }}
                >
                  <X size={14} />
                  Clear
                </button>
                <button 
                  type="button" 
                  className="btn btn-primary"
                  onClick={handleCommitImport}
                  disabled={isSubmitting || previewCounts.toEnrollCount === 0}
                >
                  <Sparkles size={16} />
                  {isSubmitting
                    ? 'Enrolling...'
                    : previewCounts.toEnrollCount > 0
                      ? `Enroll ${previewCounts.toEnrollCount} Unenrolled Student(s)`
                      : 'All Students Already Enrolled'}
                </button>
              </div>
            </div>

            {/* Summary Badges & Filter Toggle */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', padding: '10px 12px', backgroundColor: 'var(--bg-app)', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.75rem', fontWeight: '700' }}>
                <span style={{ padding: '3px 9px', borderRadius: '12px', backgroundColor: 'rgba(22, 163, 74, 0.12)', color: 'var(--primary)' }}>
                  {previewCounts.newCount} New (Will Register &amp; Enroll)
                </span>
                {previewCounts.existingToEnrollCount > 0 && (
                  <span style={{ padding: '3px 9px', borderRadius: '12px', backgroundColor: 'rgba(37, 99, 235, 0.12)', color: '#2563eb' }}>
                    {previewCounts.existingToEnrollCount} Existing Account (Will Enroll)
                  </span>
                )}
                <span style={{ padding: '3px 9px', borderRadius: '12px', backgroundColor: 'rgba(234, 88, 12, 0.12)', color: 'var(--color-warning)' }}>
                  {previewCounts.alreadyEnrolledCount} Already Enrolled (Will Skip)
                </span>
                {previewCounts.duplicateCount > 0 && (
                  <span style={{ padding: '3px 9px', borderRadius: '12px', backgroundColor: 'rgba(100, 116, 139, 0.15)', color: 'var(--text-muted)' }}>
                    {previewCounts.duplicateCount} Duplicate in File
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className={previewFilter === 'unenrolled' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                  onClick={() => setPreviewFilter('unenrolled')}
                  style={{ fontSize: '0.72rem', padding: '4px 10px' }}
                >
                  Not Yet Enrolled Only ({previewCounts.toEnrollCount})
                </button>
                <button
                  type="button"
                  className={previewFilter === 'all' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                  onClick={() => setPreviewFilter('all')}
                  style={{ fontSize: '0.72rem', padding: '4px 10px' }}
                >
                  Show All ({evaluatedParsedStudents.length})
                </button>
              </div>
            </div>

            <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
              <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border)' }}>
                    <th style={{ textAlign: 'left', padding: '10px' }}>Avatar</th>
                    <th style={{ textAlign: 'left', padding: '10px' }}>Reg No (Username/Password)</th>
                    <th style={{ textAlign: 'left', padding: '10px' }}>Parsed Name</th>
                    <th style={{ textAlign: 'left', padding: '10px' }}>Department</th>
                    <th style={{ textAlign: 'left', padding: '10px' }}>Level</th>
                    <th style={{ textAlign: 'center', padding: '10px' }}>Status Check</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedPreviewRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        All students in this CSV are already enrolled in {targetCourse ? targetCourse.code : 'this course'}. Click &ldquo;Show All&rdquo; to inspect them.
                      </td>
                    </tr>
                  ) : displayedPreviewRows.map((s, index) => (
                    <tr key={index} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px' }}>
                        <div className="user-avatar" style={{ margin: 0, width: '28px', height: '28px', fontSize: '0.75rem' }}>
                          {s.avatar}
                        </div>
                      </td>
                      <td style={{ padding: '10px', fontFamily: 'monospace', fontSize: '0.8rem' }}>{s.regNo}</td>
                      <td style={{ padding: '10px', fontWeight: 'bold' }}>{s.name}</td>
                      <td style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{s.department || 'N/A'}</td>
                      <td style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{s.level || 'N/A'}</td>
                      <td style={{ padding: '10px', textAlign: 'center' }}>
                        {s.isDuplicateInCsv ? (
                          <span style={{
                            padding: '3px 8px',
                            backgroundColor: 'rgba(100, 116, 139, 0.15)',
                            color: 'var(--text-muted)',
                            borderRadius: '12px',
                            fontSize: '0.7rem',
                            fontWeight: '700'
                          }}>
                            Duplicate in File (Skip)
                          </span>
                        ) : s.isAlreadyEnrolled ? (
                          <span style={{
                            padding: '3px 8px',
                            backgroundColor: 'rgba(234, 88, 12, 0.1)',
                            color: 'var(--color-warning)',
                            borderRadius: '12px',
                            fontSize: '0.7rem',
                            fontWeight: '700'
                          }}>
                            Already Enrolled (Will Skip)
                          </span>
                        ) : s.isExisting ? (
                          <span style={{
                            padding: '3px 8px',
                            backgroundColor: 'rgba(37, 99, 235, 0.1)',
                            color: '#2563eb',
                            borderRadius: '12px',
                            fontSize: '0.7rem',
                            fontWeight: '700'
                          }}>
                            Existing Account (Will Enroll)
                          </span>
                        ) : (
                          <span style={{
                            padding: '3px 8px',
                            backgroundColor: 'rgba(22, 163, 74, 0.1)',
                            color: 'var(--primary)',
                            borderRadius: '12px',
                            fontSize: '0.7rem',
                            fontWeight: '700'
                          }}>
                            Ready to Import
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Enrolled Students Roster Management Table */}
      <div className="card" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Users size={20} style={{ color: 'var(--primary)' }} />
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: '800', margin: 0, color: 'var(--text-title)' }}>
                Enrolled Students {targetCourse ? `— ${targetCourse.code}` : ''} ({enrolledStudentIdSet.size})
              </h3>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Edit student names/registration numbers inline, drop selected students, or drop all to re-upload cleanly.
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {selectedStudentIds.length > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  backgroundColor: 'rgba(220, 38, 38, 0.1)',
                  color: 'var(--color-danger)',
                  border: '1px solid rgba(220, 38, 38, 0.25)',
                  fontWeight: '700'
                }}
                onClick={() => setDropModal({
                  mode: 'selected',
                  studentIds: [...selectedStudentIds],
                  label: `${selectedStudentIds.length} selected student(s)`
                })}
              >
                <Trash2 size={14} />
                Drop Selected ({selectedStudentIds.length})
              </button>
            )}

            {enrolledStudentIdSet.size > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  backgroundColor: 'var(--color-danger)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: '700'
                }}
                onClick={() => setDropModal({
                  mode: 'all',
                  studentIds: Array.from(enrolledStudentIdSet),
                  label: `ALL ${enrolledStudentIdSet.size} student(s)`
                })}
              >
                <Trash2 size={14} />
                Drop All Students
              </button>
            )}
          </div>
        </div>

        {/* Search & Sort Controls */}
        {enrolledStudentIdSet.size > 0 && (
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="form-input"
                placeholder="Search by Reg No, Name, or Department..."
                value={rosterSearch}
                onChange={e => setRosterSearch(e.target.value)}
                style={{ paddingLeft: '32px', width: '100%', fontSize: '0.85rem' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '600' }}>Sort by:</span>
              <select
                className="form-select"
                value={rosterSort}
                onChange={e => setRosterSort(e.target.value)}
                style={{ fontSize: '0.82rem', padding: '6px 10px' }}
              >
                <option value="recent">Most Recently Added</option>
                <option value="regno">Reg No (A-Z)</option>
                <option value="name">Full Name (A-Z)</option>
              </select>
            </div>
          </div>
        )}

        {enrolledStudentIdSet.size === 0 ? (
          <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)', backgroundColor: 'var(--bg-app)', borderRadius: 'var(--radius-md)' }}>
            No students are currently enrolled in {targetCourse ? targetCourse.code : 'this course'}. Upload a CSV or paste a student list above to enroll students.
          </div>
        ) : enrolledStudents.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No enrolled students match &ldquo;{rosterSearch}&rdquo;.
          </div>
        ) : (
          <div style={{ maxHeight: '460px', overflowY: 'auto', overflowX: 'auto' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border)', backgroundColor: 'var(--bg-app)' }}>
                  <th style={{ width: '36px', padding: '10px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      title="Select all visible students"
                      style={{ cursor: 'pointer' }}
                    />
                  </th>
                  <th style={{ width: '44px', padding: '10px', textAlign: 'left', fontSize: '0.78rem' }}>#</th>
                  <th style={{ padding: '10px', textAlign: 'left', fontSize: '0.78rem' }}>Reg No</th>
                  <th style={{ padding: '10px', textAlign: 'left', fontSize: '0.78rem' }}>Full Name</th>
                  <th style={{ padding: '10px', textAlign: 'left', fontSize: '0.78rem' }}>Department</th>
                  <th style={{ padding: '10px', textAlign: 'left', fontSize: '0.78rem', width: '90px' }}>Level</th>
                  <th style={{ padding: '10px', textAlign: 'center', fontSize: '0.78rem', width: '120px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {enrolledStudents.map((student, idx) => {
                  const isEditing = editingStudentId === student.id;
                  const isChecked = selectedStudentIds.includes(student.id);

                  return (
                    <tr
                      key={student.id}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        backgroundColor: isEditing
                          ? 'rgba(10, 92, 54, 0.05)'
                          : isChecked
                            ? 'rgba(220, 38, 38, 0.04)'
                            : 'transparent'
                      }}
                    >
                      <td style={{ padding: '10px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectStudent(student.id)}
                          style={{ cursor: 'pointer' }}
                        />
                      </td>
                      <td style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '10px', fontFamily: 'monospace', fontSize: '0.82rem' }}>
                        {isEditing ? (
                          <input
                            type="text"
                            className="form-input"
                            value={editForm.email}
                            onChange={e => setEditForm(prev => ({ ...prev, email: e.target.value }))}
                            placeholder="Reg No"
                            style={{ padding: '5px 8px', fontSize: '0.82rem', fontFamily: 'monospace', width: '100%' }}
                          />
                        ) : (
                          student.email
                        )}
                      </td>
                      <td style={{ padding: '10px', fontWeight: '600', fontSize: '0.85rem' }}>
                        {isEditing ? (
                          <input
                            type="text"
                            className="form-input"
                            value={editForm.name}
                            onChange={e => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                            placeholder="Full Name"
                            style={{ padding: '5px 8px', fontSize: '0.82rem', width: '100%' }}
                          />
                        ) : (
                          student.name
                        )}
                      </td>
                      <td style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {isEditing ? (
                          <input
                            type="text"
                            className="form-input"
                            value={editForm.department}
                            onChange={e => setEditForm(prev => ({ ...prev, department: e.target.value }))}
                            placeholder="Department"
                            style={{ padding: '5px 8px', fontSize: '0.8rem', width: '100%' }}
                          />
                        ) : (
                          student.department || '—'
                        )}
                      </td>
                      <td style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {isEditing ? (
                          <input
                            type="number"
                            className="form-input"
                            value={editForm.level}
                            onChange={e => setEditForm(prev => ({ ...prev, level: e.target.value }))}
                            placeholder="300"
                            style={{ padding: '5px 8px', fontSize: '0.8rem', width: '72px' }}
                          />
                        ) : (
                          student.level || '—'
                        )}
                      </td>
                      <td style={{ padding: '10px', textAlign: 'center' }}>
                        {isEditing ? (
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => saveEditingStudent(student)}
                              disabled={isSavingEdit}
                              style={{ padding: '4px 8px' }}
                              title="Save changes"
                            >
                              <Save size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={cancelEditingStudent}
                              disabled={isSavingEdit}
                              style={{ padding: '4px 8px' }}
                              title="Cancel"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => startEditingStudent(student)}
                              style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--primary)', padding: '4px' }}
                              title="Edit student details"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDropModal({
                                mode: 'single',
                                studentIds: [student.id],
                                label: `${student.name} (${student.email})`
                              })}
                              style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-danger)', padding: '4px' }}
                              title="Drop student from course"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Drop Confirmation Modal */}
      {dropModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px'
          }}
        >
          <div className="card" style={{ maxWidth: '480px', width: '100%', padding: '24px', backgroundColor: '#fff' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--color-danger)', marginBottom: '12px' }}>
              <AlertTriangle size={22} />
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800' }}>
                Confirm Drop Students
              </h3>
            </div>

            <p style={{ fontSize: '0.88rem', color: 'var(--text-body)', lineHeight: '1.5', marginBottom: '16px' }}>
              Are you sure you want to drop <strong>{dropModal.label}</strong> from{' '}
              <strong>{targetCourse ? `${targetCourse.code} (${targetCourse.name})` : 'this course'}</strong>?
            </p>

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                padding: '12px',
                backgroundColor: 'var(--bg-app)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
                marginBottom: '20px',
                cursor: 'pointer',
                fontSize: '0.82rem',
                color: 'var(--text-title)',
                lineHeight: '1.4'
              }}
            >
              <input
                type="checkbox"
                checked={deleteOrphans}
                onChange={e => setDeleteOrphans(e.target.checked)}
                style={{ marginTop: '2px', cursor: 'pointer' }}
              />
              <span>
                <strong>Also delete unused student accounts</strong> (students not enrolled in any other course and with no submissions). Keep this checked when fixing a bad CSV upload so you can re-upload cleanly.
              </span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setDropModal(null)}
                disabled={isDropping}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  backgroundColor: 'var(--color-danger)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: '700'
                }}
                onClick={handleConfirmDrop}
                disabled={isDropping}
              >
                {isDropping ? 'Dropping...' : 'Yes, Drop Students'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
