// Shared utilities for handling assignment deadlines with both Date and Time
// Persists time cleanly alongside PostgreSQL DATE columns using an internal [DUE_TIME:HH:MM] marker in description.

const DUE_TIME_REGEX = /\s*\[DUE_TIME:(\d{2}:\d{2})\]\s*/g;

/**
 * Extracts clean description and combined dueDate string ("YYYY-MM-DDTHH:MM" or "YYYY-MM-DD")
 * from a raw database assignment record.
 */
export function parseAssignmentDeadlineFromDb(dbDueDate, dbDescription) {
  const rawDesc = dbDescription || '';
  let extractedTime = '';

  const match = rawDesc.match(/\[DUE_TIME:(\d{2}:\d{2})\]/);
  if (match && match[1]) {
    extractedTime = match[1];
  }

  const cleanDescription = rawDesc.replace(DUE_TIME_REGEX, '').trim();

  const rawDue = String(dbDueDate || '').trim();
  if (!rawDue) {
    return { dueDate: '', cleanDescription };
  }

  // If DB already stored a datetime (e.g., ISO timestamp or YYYY-MM-DDTHH:MM)
  if (rawDue.includes('T') || rawDue.includes(' ')) {
    const normalized = rawDue.replace(' ', 'T');
    const [datePart, timePartRaw] = normalized.split('T');
    const timePart = (timePartRaw || '').slice(0, 5);
    const finalTime = extractedTime || (timePart && timePart !== '00:00' ? timePart : '');
    return {
      dueDate: finalTime ? `${datePart}T${finalTime}` : datePart,
      cleanDescription
    };
  }

  // Standard YYYY-MM-DD date from PostgreSQL DATE column
  return {
    dueDate: extractedTime ? `${rawDue}T${extractedTime}` : rawDue,
    cleanDescription
  };
}

/**
 * Prepares database-safe `due_date` (YYYY-MM-DD) and `description` (with [DUE_TIME:HH:MM] if time is set)
 * so PostgreSQL DATE columns never truncate or reject the deadline time.
 */
export function serializeAssignmentDeadlineForDb(dueDateInput, cleanDescription) {
  const raw = String(dueDateInput || '').trim().replace(' ', 'T');
  const [datePart, timePartRaw] = raw.split('T');
  const timePart = timePartRaw ? timePartRaw.slice(0, 5) : '';

  const strippedDesc = String(cleanDescription || '').replace(DUE_TIME_REGEX, '').trim();
  const dbDescription = timePart
    ? (strippedDesc ? `${strippedDesc} [DUE_TIME:${timePart}]` : `[DUE_TIME:${timePart}]`)
    : strippedDesc;

  return {
    dbDueDate: datePart || raw,
    dbDescription,
    normalizedDueDate: timePart ? `${datePart}T${timePart}` : (datePart || raw),
    cleanDescription: strippedDesc
  };
}

/**
 * Converts any stored dueDate string into a valid HTML <input type="datetime-local"> value ("YYYY-MM-DDTHH:MM").
 */
export function toDateTimeLocalValue(dueDateStr) {
  if (!dueDateStr) return '';
  const raw = String(dueDateStr).trim().replace(' ', 'T');
  if (raw.includes('T')) {
    const [datePart, timePartRaw] = raw.split('T');
    const timePart = (timePartRaw || '23:59').slice(0, 5);
    return `${datePart}T${timePart}`;
  }
  // Legacy date-only assignment -> default time to 23:59
  return `${raw}T23:59`;
}

/**
 * Formats a deadline ("YYYY-MM-DDTHH:MM" or "YYYY-MM-DD") for display in the UI.
 */
export function formatDeadline(dueDateStr) {
  if (!dueDateStr) return 'No deadline';
  const raw = String(dueDateStr).trim().replace(' ', 'T');
  const [datePart, timePartRaw] = raw.split('T');
  const dateBits = (datePart || '').split('-').map(Number);
  if (dateBits.length !== 3 || dateBits.some(isNaN)) return dueDateStr;

  const [year, month, day] = dateBits;
  if (timePartRaw) {
    const [hourStr, minStr] = timePartRaw.slice(0, 5).split(':');
    const hour = parseInt(hourStr, 10) || 0;
    const min = parseInt(minStr, 10) || 0;
    const d = new Date(year, month - 1, day, hour, min);
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

/**
 * Checks whether the current local time has passed the assignment deadline.
 * - If time is specified (YYYY-MM-DDTHH:MM), compares exact date & time.
 * - If date-only (YYYY-MM-DD), considers the deadline to be 23:59:59 of that date.
 */
export function isDeadlinePast(dueDateStr) {
  if (!dueDateStr) return false;
  const raw = String(dueDateStr).trim().replace(' ', 'T');
  const [datePart, timePartRaw] = raw.split('T');
  const dateBits = (datePart || '').split('-').map(Number);
  if (dateBits.length !== 3 || dateBits.some(isNaN)) return false;

  const [year, month, day] = dateBits;
  let deadlineDate;
  if (timePartRaw) {
    const [hourStr, minStr] = timePartRaw.slice(0, 5).split(':');
    deadlineDate = new Date(year, month - 1, day, parseInt(hourStr, 10) || 0, parseInt(minStr, 10) || 0, 59);
  } else {
    deadlineDate = new Date(year, month - 1, day, 23, 59, 59);
  }
  return new Date() > deadlineDate;
}
