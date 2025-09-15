/* script.js - shared for admin, student, faculty pages */

// Make sure functions run after DOM ready
document.addEventListener('DOMContentLoaded', () => {
  // Bind admin buttons if they exist
  const addClassBtn = document.getElementById('addClassBtn');
  if (addClassBtn) addClassBtn.addEventListener('click', addClass);

  const generateBtn = document.getElementById('generateBtn');
  if (generateBtn) generateBtn.addEventListener('click', generateTimetable);

  const clearAllBtn = document.getElementById('clearAllBtn');
  if (clearAllBtn) clearAllBtn.addEventListener('click', () => {
    if (confirm('Clear stored timetables and workload?')) {
      localStorage.removeItem('classTimetables');
      localStorage.removeItem('facultyWorkload');
      location.reload();
    }
  });

  // Student page
  const showClassBtn = document.getElementById('showClassBtn');
  if (showClassBtn) showClassBtn.addEventListener('click', showClassTimetable);

  // Faculty page
  const showFacultyBtn = document.getElementById('showFacultyBtn');
  if (showFacultyBtn) showFacultyBtn.addEventListener('click', showFacultyTimetable);

  // Populate selects if data exists and add a default class card in admin
  if (document.getElementById('classInputs')) {
    // Add one class card by default for convenience
    addClass();
  }

  // fill selects on student/faculty pages
  populateSelects();
});

// Helper to populate student/faculty selects from localStorage
function populateSelects() {
  const timetables = JSON.parse(localStorage.getItem('classTimetables') || '{}');
  const facultyWorkload = JSON.parse(localStorage.getItem('facultyWorkload') || '{}');

  const classSelect = document.getElementById('classSelect');
  if (classSelect) {
    classSelect.innerHTML = '';
    for (let cls in timetables) {
      let opt = document.createElement('option');
      opt.value = cls;
      opt.textContent = cls;
      classSelect.appendChild(opt);
    }
    if (Object.keys(timetables).length === 0) {
      let opt = document.createElement('option');
      opt.textContent = 'No generated timetable yet';
      opt.value = '';
      classSelect.appendChild(opt);
    }
  }

  const facultySelect = document.getElementById('facultySelect');
  if (facultySelect) {
    facultySelect.innerHTML = '';
    for (let f in facultyWorkload) {
      let opt = document.createElement('option');
      opt.value = f;
      opt.textContent = f;
      facultySelect.appendChild(opt);
    }
    if (Object.keys(facultyWorkload).length === 0) {
      let opt = document.createElement('option');
      opt.textContent = 'No generated timetable yet';
      opt.value = '';
      facultySelect.appendChild(opt);
    }
  }
}

/* ------------------ ADMIN: Add Class Card ------------------ */
let classCount = 0;
function addClass() {
  classCount++;
  const container = document.getElementById('classInputs');
  if (!container) return;
  const div = document.createElement('div');
  div.className = 'card p-3 my-2';
  div.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-2">
      <h5>Class ${classCount}</h5>
      <button type="button" class="btn btn-sm btn-danger removeClassBtn">Remove</button>
    </div>
    <label>Class/Division Name</label>
    <input type="text" class="form-control className mb-2" placeholder="CSE-3A" value="Class-${classCount}">
    <label>Subjects (comma separated)</label>
    <input type="text" class="form-control subjects mb-2" placeholder="Math, Physics, DBMS">
    <label>Lectures per week (comma separated)</label>
    <input type="text" class="form-control lectures mb-2" placeholder="4,3,2">
    <label>Assigned Faculty (comma separated, same order as subjects)</label>
    <input type="text" class="form-control faculties mb-2" placeholder="Dr. A, Dr. B, Dr. C">
  `;
  container.appendChild(div);

  // attach remove handler
  div.querySelector('.removeClassBtn').addEventListener('click', () => {
    div.remove();
  });
}

/* ------------------ ADMIN: Generate Timetable ------------------ */
function generateTimetable() {
  try {
    const numSlots = parseInt(document.getElementById('slots').value) || 5;
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    let classes = [];
    let facultyWorkload = {};

    // Collect class data
    const cards = document.querySelectorAll('#classInputs .card');
    if (cards.length === 0) {
      alert('Add at least one class first.');
      return;
    }

    cards.forEach(card => {
      const className = (card.querySelector('.className')?.value || '').trim();
      const subjectsRaw = (card.querySelector('.subjects')?.value || '').trim();
      const lecturesRaw = (card.querySelector('.lectures')?.value || '').trim();
      const facultiesRaw = (card.querySelector('.faculties')?.value || '').trim();

      if (!className) {
        throw new Error('One class is missing a class/division name.');
      }

      const subjects = subjectsRaw.split(',').map(s => s.trim()).filter(Boolean);
      const lectures = lecturesRaw.split(',').map(x => parseInt(x.trim())).filter(x => !Number.isNaN(x));
      const faculties = facultiesRaw.split(',').map(s => s.trim()).filter(Boolean);

      if (subjects.length === 0) {
        throw new Error(`Class "${className}" must have at least one subject.`);
      }
      if (lectures.length !== subjects.length) {
        throw new Error(`For class "${className}" number of lectures must match number of subjects.`);
      }
      // If faculty count mismatches, fill with "TBD"
      while (faculties.length < subjects.length) faculties.push('TBD');

      // Build sessions pool
      const sessions = [];
      subjects.forEach((sub, i) => {
        const count = lectures[i] || 0;
        for (let k = 0; k < count; k++) sessions.push({ subject: sub, faculty: faculties[i] });
      });

      classes.push({ name: className, sessions, timetable: {} });
    });

    // Shuffle helper
    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
    classes.forEach(c => c.sessions = shuffle(c.sessions));

    // Assign sessions slot-by-slot while preventing teacher clashes
    days.forEach(day => {
      for (let slot = 0; slot < numSlots; slot++) {
        classes.forEach(cls => {
          if (!cls.timetable[day]) cls.timetable[day] = [];
          let assigned = null;

          for (let i = 0; i < cls.sessions.length; i++) {
            const session = cls.sessions[i];

            // Is teacher busy in other class at this day/slot?
            const teacherBusy = classes.some(other =>
              other !== cls &&
              other.timetable[day] &&
              other.timetable[day][slot] &&
              other.timetable[day][slot].faculty === session.faculty
            );

            if (!teacherBusy) {
              assigned = session;
              cls.sessions.splice(i, 1);
              break;
            }
          }

          cls.timetable[day][slot] = assigned ? assigned : { subject: 'Free', faculty: '-' };
          if (assigned) facultyWorkload[assigned.faculty] = (facultyWorkload[assigned.faculty] || 0) + 1;
        });
      }
    });

    // Save structured JSON
    const timetableData = {};
    classes.forEach(c => {
      timetableData[c.name] = { days, slots: numSlots, timetable: c.timetable };
    });
    localStorage.setItem('classTimetables', JSON.stringify(timetableData));
    localStorage.setItem('facultyWorkload', JSON.stringify(facultyWorkload));

    // Render Admin page
    const timetableDiv = document.getElementById('timetable');
    timetableDiv.innerHTML = '';
    classes.forEach(c => {
      let html = `<h4>${c.name}</h4><table class='table table-bordered'><thead><tr><th>Day</th>`;
      for (let i = 1; i <= numSlots; i++) html += `<th>Slot ${i}</th>`;
      html += `</tr></thead><tbody>`;
      c.days = c.days || ['Mon','Tue','Wed','Thu','Fri']; // safety
      c.days.forEach(day => {
        html += `<tr><td>${day}</td>`;
        for (let s = 0; s < numSlots; s++) {
          const cell = c.timetable[day][s];
          html += `<td><b>${cell.subject}</b><br>${cell.faculty}</td>`;
        }
        html += `</tr>`;
      });
      html += `</tbody></table>`;
      timetableDiv.insertAdjacentHTML('beforeend', html);
    });

    // Render workload
    const workloadDiv = document.getElementById('workload');
    let wHtml = `<table class='table table-bordered'><thead><tr><th>Faculty</th><th>Total Lectures</th></tr></thead><tbody>`;
    for (let f in facultyWorkload) {
      wHtml += `<tr><td>${f}</td><td>${facultyWorkload[f]}</td></tr>`;
    }
    wHtml += `</tbody></table>`;
    workloadDiv.innerHTML = wHtml;

    // Update selects on other pages if open
    populateSelects();
    alert('Timetable generated & saved. Open Student / Faculty pages to view.');
  } catch (err) {
    console.error(err);
    alert('Error: ' + err.message);
  }
}

/* ------------------ STUDENT: Show Class Timetable ------------------ */
function showClassTimetable() {
  const className = document.getElementById('classSelect')?.value;
  if (!className) { alert('Select a class'); return; }

  const timetables = JSON.parse(localStorage.getItem('classTimetables') || '{}');
  const data = timetables[className];
  if (!data) { alert('No timetable data for selected class'); return; }

  let html = `<h4>${className}</h4><table class="table table-bordered"><thead><tr><th>Day</th>`;
  for (let i = 1; i <= data.slots; i++) html += `<th>Slot ${i}</th>`;
  html += `</tr></thead><tbody>`;

  data.days.forEach(day => {
    html += `<tr><td>${day}</td>`;
    for (let s = 0; s < data.slots; s++) {
      const cell = data.timetable[day][s] || { subject: 'Free', faculty: '-' };
      html += `<td><b>${cell.subject}</b><br>${cell.faculty}</td>`;
    }
    html += `</tr>`;
  });

  html += `</tbody></table>`;
  document.getElementById('studentTable').innerHTML = html;
}

/* ------------------ FACULTY: Show Personal Timetable ------------------ */
function showFacultyTimetable() {
  const faculty = document.getElementById('facultySelect')?.value;
  if (!faculty) { alert('Select faculty'); return; }

  const timetables = JSON.parse(localStorage.getItem('classTimetables') || '{}');
  let html = '';

  for (let cls in timetables) {
    const data = timetables[cls];
    html += `<h4>${cls}</h4><table class="table table-bordered"><thead><tr><th>Day</th>`;
    for (let i = 1; i <= data.slots; i++) html += `<th>Slot ${i}</th>`;
    html += `</tr></thead><tbody>`;

    data.days.forEach(day => {
      html += `<tr><td>${day}</td>`;
      for (let s = 0; s < data.slots; s++) {
        const cell = data.timetable[day][s] || { subject: 'Free', faculty: '-' };
        if (cell.faculty === faculty) html += `<td><b>${cell.subject}</b><br>${cell.faculty}</td>`;
        else html += `<td>-</td>`;
      }
      html += `</tr>`;
    });

    html += `</tbody></table>`;
  }

  document.getElementById('facultyTable').innerHTML = html;
  const fw = JSON.parse(localStorage.getItem('facultyWorkload') || '{}');
  document.getElementById('facultyWorkload').textContent = `${faculty} has ${fw[faculty] || 0} lectures this week.`;
}
