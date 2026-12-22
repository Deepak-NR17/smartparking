const API_BASE = '/api';

let currentUser = null;
let authToken = localStorage.getItem('smartpark_token') || '';

const toastEl = document.getElementById('toast');
const authSection = document.getElementById('authSection');
const appSection = document.getElementById('appSection');
const userBar = document.getElementById('userBar');
const userLabel = document.getElementById('userLabel');
const adminTabBtn = document.getElementById('adminTabBtn');

function showToast(message, type = 'success') {
  toastEl.textContent = message;
  toastEl.className = `toast ${type}`;
  toastEl.classList.remove('hidden');
  setTimeout(() => toastEl.classList.add('hidden'), 4000);
}

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Request failed');
  }
  return data;
}

function setDefaultBookingTimes() {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  const start = new Date(now.getTime() + 60 * 60 * 1000);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const toLocalInput = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  document.getElementById('bookStartTime').value = toLocalInput(start);
  document.getElementById('bookEndTime').value = toLocalInput(end);
}

function formatDate(iso) {
  return new Date(iso).toLocaleString();
}

function switchAuthTab(tab) {
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authTab === tab);
  });
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
}

function switchView(view) {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  document.querySelectorAll('.view').forEach((section) => {
    section.classList.toggle('hidden', section.id !== `view-${view}`);
  });

  if (view === 'slots') loadSlots();
  if (view === 'history') loadMyBookings();
  if (view === 'admin') loadAdminDashboard();
}

function updateUIForUser() {
  if (!currentUser) {
    authSection.classList.remove('hidden');
    appSection.classList.add('hidden');
    userBar.classList.add('hidden');
    return;
  }

  authSection.classList.add('hidden');
  appSection.classList.remove('hidden');
  userBar.classList.remove('hidden');
  userLabel.textContent = `${currentUser.name} (${currentUser.role.toUpperCase()})`;
  adminTabBtn.classList.toggle('hidden', currentUser.role !== 'admin');
  setDefaultBookingTimes();
  switchView('slots');
}

async function loadSlots() {
  try {
    const vehicleType = document.getElementById('filterType').value;
    const status = document.getElementById('filterStatus').value;
    const params = new URLSearchParams();
    if (vehicleType) params.set('vehicleType', vehicleType);
    if (status) params.set('status', status);

    const data = await apiFetch(`/slots?${params.toString()}`);

    document.getElementById('slotSummary').innerHTML = `
      <div class="stat-box"><div class="label">Total Slots</div><div class="value">${data.summary.total}</div></div>
      <div class="stat-box"><div class="label">Available</div><div class="value">${data.summary.available}</div></div>
      <div class="stat-box"><div class="label">Occupied</div><div class="value">${data.summary.occupied}</div></div>
    `;

    const grid = document.getElementById('slotsGrid');
    if (data.slots.length === 0) {
      grid.innerHTML = '<p class="muted">No parking slots match this filter.</p>';
      return;
    }

    grid.innerHTML = data.slots
      .map((slot) => {
        const stateClass = slot.isOccupied ? 'occupied' : 'available';
        const stateText = slot.isOccupied ? 'Occupied' : 'Available';
        return `
          <div class="slot-card ${stateClass}">
            <div class="slot-top">
              <span class="slot-number">${slot.slotNumber}</span>
              <span class="badge badge-${stateClass}">${stateText}</span>
            </div>
            <div><strong>${slot.vehicleType}</strong></div>
            <div class="muted">${slot.floor} Floor • Zone ${slot.zone}</div>
            <div class="muted">₹${slot.hourlyRate}/hour</div>
          </div>
        `;
      })
      .join('');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function loadMyBookings() {
  try {
    const data = await apiFetch('/bookings/my');
    const body = document.getElementById('myBookingsBody');

    if (data.bookings.length === 0) {
      body.innerHTML = '<tr><td colspan="9" class="muted">No bookings yet.</td></tr>';
      return;
    }

    body.innerHTML = data.bookings
      .map((b) => {
        const badgeClass = b.status === 'BOOKED' ? 'badge-booked' : 'badge-cancelled';
        const actionBtn =
          b.status === 'BOOKED'
            ? `<button class="btn btn-danger btn-sm" onclick="cancelBooking('${b.bookingId}')">Cancel</button>`
            : '<span class="muted">—</span>';

        return `
          <tr>
            <td><strong>${b.bookingId}</strong></td>
            <td>${b.slotNumber}</td>
            <td>${b.vehicleType} (${b.vehicleNumber})</td>
            <td>${formatDate(b.startTime)}</td>
            <td>${formatDate(b.endTime)}</td>
            <td>${b.durationHours}h</td>
            <td>₹${b.totalAmount}</td>
            <td><span class="badge ${badgeClass}">${b.status}</span></td>
            <td>${actionBtn}</td>
          </tr>
        `;
      })
      .join('');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

window.cancelBooking = async function cancelBooking(bookingId) {
  try {
    const data = await apiFetch(`/bookings/${bookingId}/cancel`, { method: 'PATCH' });
    showToast(data.message, 'success');
    loadMyBookings();
    loadSlots();
  } catch (error) {
    showToast(error.message, 'error');
  }
};

async function loadAdminDashboard() {
  try {
    const [dashData, usersData, bookingsData] = await Promise.all([
      apiFetch('/admin/dashboard'),
      apiFetch('/admin/users'),
      apiFetch('/admin/bookings')
    ]);

    const s = dashData.stats;
    document.getElementById('adminStatsGrid').innerHTML = `
      <div class="stat-box"><div class="label">Registered Users</div><div class="value">${s.users.totalRegisteredUsers}</div></div>
      <div class="stat-box"><div class="label">Total Slots</div><div class="value">${s.slots.total}</div></div>
      <div class="stat-box"><div class="label">CAR (Free / Used)</div><div class="value">${s.slots.car.available} / ${s.slots.car.occupied}</div></div>
      <div class="stat-box"><div class="label">BIKE (Free / Used)</div><div class="value">${s.slots.bike.available} / ${s.slots.bike.occupied}</div></div>
      <div class="stat-box"><div class="label">Active Bookings</div><div class="value">${s.bookings.active}</div></div>
      <div class="stat-box"><div class="label">Active Revenue</div><div class="value">₹${s.revenue.activeBookingsRevenue}</div></div>
    `;

    document.getElementById('adminUsersBody').innerHTML = usersData.users
      .map(
        (u) => `
        <tr>
          <td>${u.name}</td>
          <td>${u.email}</td>
          <td>${u.phone || '—'}</td>
          <td>${u.role.toUpperCase()}</td>
        </tr>`
      )
      .join('');

    const bookingsBody = document.getElementById('adminBookingsBody');
    if (bookingsData.bookings.length === 0) {
      bookingsBody.innerHTML = '<tr><td colspan="7" class="muted">No reservations yet.</td></tr>';
    } else {
      bookingsBody.innerHTML = bookingsData.bookings
        .map((b) => {
          const badgeClass = b.status === 'BOOKED' ? 'badge-booked' : 'badge-cancelled';
          return `
            <tr>
              <td><strong>${b.bookingId}</strong></td>
              <td>${b.user ? b.user.name : 'N/A'}</td>
              <td>${b.slotNumber}</td>
              <td>${b.vehicleType} (${b.vehicleNumber})</td>
              <td>${b.durationHours}h</td>
              <td>₹${b.totalAmount}</td>
              <td><span class="badge ${badgeClass}">${b.status}</span></td>
            </tr>`;
        })
        .join('');
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}

// Event Listeners
document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
});

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value
      })
    });
    authToken = data.token;
    currentUser = data.user;
    localStorage.setItem('smartpark_token', authToken);
    showToast(`Welcome back, ${currentUser.name}!`);
    updateUIForUser();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('regName').value,
        email: document.getElementById('regEmail').value,
        phone: document.getElementById('regPhone').value,
        password: document.getElementById('regPassword').value
      })
    });
    authToken = data.token;
    currentUser = data.user;
    localStorage.setItem('smartpark_token', authToken);
    showToast('Account created successfully!');
    updateUIForUser();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  authToken = '';
  currentUser = null;
  localStorage.removeItem('smartpark_token');
  updateUIForUser();
  showToast('Logged out.');
});

document.getElementById('bookingForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const resultBox = document.getElementById('bookingResult');
  try {
    const data = await apiFetch('/bookings', {
      method: 'POST',
      body: JSON.stringify({
        vehicleType: document.getElementById('bookVehicleType').value,
        vehicleNumber: document.getElementById('bookVehicleNumber').value,
        startTime: new Date(document.getElementById('bookStartTime').value).toISOString(),
        endTime: new Date(document.getElementById('bookEndTime').value).toISOString()
      })
    });
    const b = data.booking;
    resultBox.innerHTML = `
      <strong>Booking Confirmed!</strong><br />
      Booking ID: <strong>${b.bookingId}</strong> | Allocated Slot: <strong>${b.slotNumber}</strong> (${b.floor} Floor, Zone ${b.zone})<br />
      Duration: ${b.durationHours} hour(s) × ₹${b.hourlyRate}/hr = <strong>₹${b.totalAmount}</strong>
    `;
    resultBox.classList.remove('hidden');
    showToast(data.message, 'success');
    document.getElementById('bookVehicleNumber').value = '';
  } catch (error) {
    resultBox.classList.add('hidden');
    showToast(error.message, 'error');
  }
});

document.getElementById('addSlotForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/slots', {
      method: 'POST',
      body: JSON.stringify({
        slotNumber: document.getElementById('slotNumber').value,
        vehicleType: document.getElementById('slotVehicleType').value,
        floor: document.getElementById('slotFloor').value,
        zone: document.getElementById('slotZone').value,
        hourlyRate: Number(document.getElementById('slotRate').value)
      })
    });
    showToast(data.message, 'success');
    document.getElementById('slotNumber').value = '';
    loadAdminDashboard();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('filterType').addEventListener('change', loadSlots);
document.getElementById('filterStatus').addEventListener('change', loadSlots);
document.getElementById('refreshSlotsBtn').addEventListener('click', loadSlots);
document.getElementById('refreshHistoryBtn').addEventListener('click', loadMyBookings);
document.getElementById('refreshAdminBtn').addEventListener('click', loadAdminDashboard);

// Auto-login if a valid JWT token exists in localStorage
(async function init() {
  if (authToken) {
    try {
      const data = await apiFetch('/auth/me');
      currentUser = data.user;
    } catch {
      authToken = '';
      localStorage.removeItem('smartpark_token');
    }
  }
  updateUIForUser();
})();
