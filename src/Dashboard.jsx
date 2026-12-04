import React, { useEffect, useState } from 'react';
import { supabase } from './supabaseClient.js';

const NAV = [
{ key: 'overview', label: 'Dashboard' },
{ key: 'bookings', label: 'Bookings' },
{ key: 'bookingsettings', label: 'Booking Settings' },
{ key: 'clients', label: 'Clients' },
{ key: 'finance', label: 'Income & Expenses' },
{ key: 'pricelist', label: 'Price list' },
{ key: 'todo', label: 'To-do' },
{ key: 'stock', label: 'Stock' },
{ key: 'branding', label: 'Branding' },
{ key: 'support', label: 'Support' },
];

const PLANS = [
{ key: 'basic', label: 'Basic', price: '$399', blurb: 'Full studio management app. Clients, finances, price list. Manual calendar entry.' },
{ key: 'pro', label: 'Pro', price: '$799', blurb: 'Everything in Basic, plus 24/7 online booking, email confirmations and deposit handling.' },
{ key: 'studio', label: 'Studio', price: '$1,299', blurb: 'Everything in Pro, plus custom branding, business setup, payroll & super, and tax/BAS support.' },
];

export default function Dashboard({ session }) {
const [page, setPage] = useState('overview');
const [studio, setStudio] = useState(null);
const [loadingStudio, setLoadingStudio] = useState(true);

useEffect(() => {
(async () => {
const { data } = await supabase.from('studios').select('*').eq('owner_email', session.user.email).maybeSingle();
setStudio(data);
setLoadingStudio(false);
})();
}, [session]);

useEffect(() => {
if (studio) document.title = studio.name + ' · Dashboard';
}, [studio]);

if (loadingStudio) return <div className="main">Loading…</div>;

if (!studio) {
return <Onboarding session={session} onCreated={setStudio} />;
}

if (!studio.unlocked) {
const checkoutStatus = new URLSearchParams(window.location.search).get('checkout');
return <Locked studio={studio} onUpdate={setStudio} checkoutStatus={checkoutStatus} />;
}

return (
<div className="app">
<nav className="sidebar">
{studio.logo_url ? (
<img src={studio.logo_url} alt={studio.name} className="brand-logo" />
) : (
<div className="brand">{studio.name}<span style={{color:'var(--plum)'}}>.</span></div>
)}
<span className="brand-sub">{(NAV.find(n => n.key === page) || {}).label?.toUpperCase()}</span>
{NAV.filter(item => studio.tier !== 'basic' || item.key !== 'bookingsettings').map(item => (
<div key={item.key} className={'nav-item' + (page === item.key ? ' active' : '')} onClick={() => setPage(item.key)}>
<span className="nav-dot"></span>{item.label}
</div>
))}
<div className="nav-item logout-item" onClick={() => supabase.auth.signOut()}>
<span className="nav-dot"></span>Sign out
</div>
</nav>
<div className="main">
{page === 'overview' && <Overview studio={studio} />}
{page === 'bookings' && <Bookings studio={studio} />}
{page === 'bookingsettings' && <BookingSettings studio={studio} />}
{page === 'clients' && <Clients studio={studio} />}
{page === 'finance' && <Finance studio={studio} />}
{page === 'pricelist' && <PriceList studio={studio} />}
{page === 'todo' && <Todo studio={studio} />}
{page === 'stock' && <Stock studio={studio} />}
{page === 'branding' && <Branding studio={studio} onUpdate={setStudio} />}
{page === 'support' && <Support studio={studio} session={session} />}
</div>
</div>
);
}

function Onboarding({ session, onCreated }) {
const [name, setName] = useState('');
const [slug, setSlug] = useState('');
const [error, setError] = useState('');
const [saving, setSaving] = useState(false);

async function create(e) {
e.preventDefault();
setSaving(true);
setError('');
const { data, error } = await supabase.from('studios').insert({
name,
owner_email: session.user.email,
booking_slug: slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
}).select().single();
if (error) {
setError(error.message.includes('duplicate') ? 'That booking link is already taken — try another.' : error.message);
setSaving(false);
return;
}
await supabase.from('booking_settings').insert({ studio_id: data.id });
onCreated(data);
setSaving(false);
}

return (
<div className="login-shell">
<div className="login-card">
<div className="login-brand">Set up your studio</div>
<p className="sub center" style={{margin:'0 0 24px'}}>Just the basics — you can change everything later.</p>
<form onSubmit={create}>
<div className="field"><label>Studio name</label><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Willow & Vine Studio" required /></div>
<div className="field"><label>Booking link</label><input value={slug} onChange={e => setSlug(e.target.value)} placeholder="e.g. willow-vine" required /></div>
{error && <div className="error-msg">{error}</div>}
<button className="btn btn-solid" type="submit" style={{width:'100%', justifyContent:'center'}} disabled={saving}>{saving ? 'Creating…' : 'Create studio'}</button>
</form>
</div>
</div>
);
}

function Locked({ studio, onUpdate, checkoutStatus }) {
const [selectedTier, setSelectedTier] = useState(studio.tier || 'pro');
const [redirecting, setRedirecting] = useState(false);
const [error, setError] = useState('');
const [confirming, setConfirming] = useState(checkoutStatus === 'success');

useEffect(() => {
if (checkoutStatus !== 'success') return;
let attempts = 0;
const interval = setInterval(async () => {
attempts += 1;
const { data } = await supabase.from('studios').select('*').eq('id', studio.id).maybeSingle();
if (data?.unlocked) {
clearInterval(interval);
onUpdate(data);
} else if (attempts >= 10) {
clearInterval(interval);
setConfirming(false);
}
}, 2000);
return () => clearInterval(interval);
}, [checkoutStatus, studio.id, onUpdate]);

async function goToCheckout() {
setRedirecting(true);
setError('');
try {
const res = await fetch('/api/create-checkout-session', {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ studioId: studio.id, tier: selectedTier, ownerEmail: studio.owner_email }),
});
const data = await res.json();
if (!res.ok || !data.url) {
setError('Something went wrong starting checkout — please try again.');
setRedirecting(false);
return;
}
window.location.href = data.url;
} catch (e) {
setError('Something went wrong starting checkout — please try again.');
setRedirecting(false);
}
}

if (confirming) {
return (
<div className="login-shell">
<div className="login-card center">
<div className="login-brand">StudioDesk<span style={{color:'var(--plum)'}}>.</span></div>
<p className="sub" style={{margin:'16px 0 0'}}>Confirming your payment…</p>
</div>
</div>
);
}

return (
<div className="login-shell">
<div className="login-card" style={{maxWidth:640}}>
<div className="login-brand">{studio.name}<span style={{color:'var(--plum)'}}>.</span></div>
<p className="sub center" style={{margin:'8px 0 28px'}}>Pick a plan to unlock your dashboard.</p>
{checkoutStatus === 'cancelled' && <div className="error-msg" style={{marginBottom:16}}>Payment was cancelled — pick a plan below to try again.</div>}
<div style={{display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:12, marginBottom:24}}>
{PLANS.map(p => (
<div key={p.key} onClick={() => setSelectedTier(p.key)}
style={{
border: selectedTier === p.key ? '2px solid var(--plum)' : '1px solid var(--hairline-strong)',
borderRadius:6, padding:16, cursor:'pointer', background: selectedTier === p.key ? 'var(--band-light)' : 'transparent',
}}>
<div style={{fontFamily:'var(--font-label)', fontSize:'0.72rem', letterSpacing:'0.06em', textTransform:'uppercase', color:'var(--body-soft)'}}>{p.label}</div>
<div style={{fontFamily:'var(--font-display)', fontWeight:500, fontSize:'1.6rem', margin:'6px 0'}}>{p.price}</div>
<div style={{fontSize:'0.8rem', color:'var(--body-soft)', lineHeight:1.5}}>{p.blurb}</div>
</div>
))}
</div>
{error && <div className="error-msg">{error}</div>}
<button className="btn btn-solid" style={{width:'100%', justifyContent:'center'}} onClick={goToCheckout} disabled={redirecting}>
{redirecting ? 'Redirecting to payment…' : `Continue to payment — ${PLANS.find(p => p.key === selectedTier)?.price}`}
</button>
<div style={{textAlign:'center', marginTop:16}}>
<span className="nav-item logout-item" style={{display:'inline', cursor:'pointer'}} onClick={() => supabase.auth.signOut()}>Sign out</span>
</div>
</div>
</div>
);
}

function Branding({ studio, onUpdate }) {
const [name, setName] = useState(studio.name || '');
const [logoUrl, setLogoUrl] = useState(studio.logo_url || '');
const [saving, setSaving] = useState(false);
const [saved, setSaved] = useState(false);
const [error, setError] = useState('');

async function save(e) {
e.preventDefault();
setSaving(true);
setSaved(false);
setError('');
const { data, error } = await supabase.from('studios').update({ name, logo_url: logoUrl || null }).eq('id', studio.id).select().single();
setSaving(false);
if (error) { setError(error.message); return; }
onUpdate(data);
setSaved(true);
}

return (
<>
<div className="page-head">
<span className="eyebrow">Branding</span>
<h1>Make it yours</h1>
<p className="sub">Your name and logo appear on your dashboard and on your public booking page.</p>
</div>
<div className="settings-card" style={{maxWidth:480}}>
<form onSubmit={save}>
<div className="field">
<label>Studio name</label>
<input value={name} onChange={e => setName(e.target.value)} required />
</div>
<div className="field">
<label>Logo URL (optional)</label>
<input value={logoUrl} onChange={e => setLogoUrl(e.target.value)} placeholder="https://... (paste a hosted image link)" />
</div>
{logoUrl && (
<div style={{margin:'6px 0 20px'}}>
<span className="brand-sub" style={{display:'block', marginBottom:8}}>Preview</span>
<img src={logoUrl} alt="Logo preview" style={{maxHeight:60, maxWidth:220, objectFit:'contain'}} />
</div>
)}
{error && <div className="error-msg">{error}</div>}
<button className="btn btn-solid" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save branding'}</button>
{saved && <span style={{marginLeft:12, color:'var(--plum)', fontSize:'0.85rem'}}>Saved ✓</span>}
</form>
</div>
</>
);
}

function Overview({ studio }) {
const [stats, setStats] = useState({ todayBookings: 0, monthIncome: 0, lowStock: 0, openTodos: 0 });
const [recent, setRecent] = useState([]);
useEffect(() => {
(async () => {
const today = new Date().toISOString().slice(0, 10);
const monthStart = new Date(); monthStart.setDate(1);
const [{ count: todayBookings }, { data: tx }, { data: stock }, { count: openTodos }, { data: appts }] = await Promise.all([
supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('studio_id', studio.id).eq('appointment_date', today),
supabase.from('transactions').select('type, amount').eq('studio_id', studio.id).gte('created_at', monthStart.toISOString()),
supabase.from('stock_items').select('id').eq('studio_id', studio.id).lte('qty', 0),
supabase.from('todos').select('id', { count: 'exact', head: true }).eq('studio_id', studio.id).eq('done', false),
supabase.from('appointments').select('service_name, appointment_date, appointment_time, created_at').eq('studio_id', studio.id).order('created_at', { ascending: false }).limit(5),
]);
const monthIncome = (tx || []).reduce((sum, t) => sum + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)), 0);
setStats({ todayBookings: todayBookings || 0, monthIncome, lowStock: (stock || []).length, openTodos: openTodos || 0 });
setRecent(appts || []);
})();
}, [studio]);

const hour = new Date().getHours();
const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

return (
<>
<div className="page-head">
<span className="eyebrow">Overview</span>
<h1>{greeting}, {studio.name}.</h1>
<p className="sub">Everything about your studio in one place.</p>
</div>
<div className="stat-grid">
<div className="stat"><div className="num">{stats.todayBookings}</div><div className="lbl">Bookings today</div></div>
<div className="stat"><div className="num">${stats.monthIncome.toFixed(0)}</div><div className="lbl">Net this month</div></div>
<div className="stat"><div className="num">{stats.lowStock}</div><div className="lbl">Low stock items</div></div>
<div className="stat"><div className="num">{stats.openTodos}</div><div className="lbl">Open to-dos</div></div>
</div>
<div className="activity">
{recent.map((a, i) => (
<div className="row" key={i}><span>{a.service_name} — {a.appointment_date} {a.appointment_time}</span><span>booked</span></div>
))}
{recent.length === 0 && <div className="row"><span>No bookings yet</span><span></span></div>}
</div>
</>
);
}

function Bookings({ studio }) {
const [rows, setRows] = useState([]);
const [clients, setClients] = useState([]);
const [services, setServices] = useState([]);
const [linkCopied, setLinkCopied] = useState(false);
const [showAddAppt, setShowAddAppt] = useState(false);
const [newApptDate, setNewApptDate] = useState(() => new Date().toISOString().slice(0,10));
const [newApptTime, setNewApptTime] = useState('09:00');
const [newApptServiceId, setNewApptServiceId] = useState('');
const [newApptClientId, setNewApptClientId] = useState('');
const [newClientName, setNewClientName] = useState('');
const [newClientPhone, setNewClientPhone] = useState('');
const [addApptError, setAddApptError] = useState('');

async function load() {
const [{ data: appts }, { data: cls }, { data: svc }] = await Promise.all([
supabase.from('appointments').select('*').eq('studio_id', studio.id).order('appointment_date', { ascending: false }).order('appointment_time'),
supabase.from('clients').select('*').eq('studio_id', studio.id).order('name'),
supabase.from('services').select('*').eq('studio_id', studio.id).order('sort_order'),
]);
setRows(appts || []);
setClients(cls || []);
setServices(svc || []);
if (!newApptServiceId && svc && svc.length) setNewApptServiceId(svc[0].id);
}
useEffect(() => { load(); }, [studio]);

function clientName(id) {
const c = clients.find(c => c.id === id);
return c ? c.name : '—';
}

async function addManualAppt() {
if (!newApptDate || !newApptTime) return;
const svc = services.find(s => s.id === newApptServiceId);
if (!svc) { setAddApptError('Add a service to your price list first.'); return; }
setAddApptError('');
let clientId = newApptClientId;
if (!clientId) {
if (!newClientName) { setAddApptError('Select a client or enter a new client name.'); return; }
const { data: newClient, error: clientErr } = await supabase.from('clients').insert({ studio_id: studio.id, name: newClientName, phone: newClientPhone || null }).select().single();
if (clientErr) { setAddApptError(clientErr.message); return; }
clientId = newClient.id;
}
const reference = 'SD-' + Math.random().toString(36).slice(2, 8).toUpperCase();
const { error } = await supabase.from('appointments').insert({
studio_id: studio.id,
client_id: clientId,
service_id: svc.id,
reference,
appointment_date: newApptDate,
appointment_time: newApptTime,
duration_mins: svc.duration_mins || 60,
price: svc.price,
service_name: svc.name,
});
if (error) { setAddApptError(error.message.includes('unique') ? 'That time slot is already booked.' : error.message); return; }
setNewApptClientId(''); setNewClientName(''); setNewClientPhone(''); setNewApptTime('09:00'); setShowAddAppt(false);
load();
}

return (
<>
<div className="page-head" style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start'}}>
<div><span className="eyebrow">Bookings</span><h1>Upcoming &amp; past classes</h1></div>
<div style={{display:'flex', gap:10}}>
<button className="btn btn-outline" onClick={() => setShowAddAppt(true)}>+ Manual</button>
{studio.tier === 'basic' ? (
<span className="sub" style={{fontSize:'0.8rem'}}>Online booking is a Pro feature — upgrade to get your booking link.</span>
) : (
<button className="btn btn-outline" onClick={() => { navigator.clipboard.writeText(`https://app.studiodesk.store/book/${studio.booking_slug}`); setLinkCopied(true); setTimeout(() => setLinkCopied(false), 2000); }}>🔗 {linkCopied ? 'Copied!' : 'Booking Link'}</button>
)}
</div>
</div>
{showAddAppt && (
<div className="manual-form">
<div className="two-col">
<div className="field"><label>Date</label><input type="date" value={newApptDate} onChange={e => setNewApptDate(e.target.value)} /></div>
<div className="field"><label>Time</label><input type="time" value={newApptTime} onChange={e => setNewApptTime(e.target.value)} /></div>
</div>
<div className="field"><label>Client</label><select value={newApptClientId} onChange={e => setNewApptClientId(e.target.value)}><option value="">+ New client</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
{!newApptClientId && (
<div className="two-col">
<div className="field"><label>New client name</label><input value={newClientName} onChange={e => setNewClientName(e.target.value)} /></div>
<div className="field"><label>Phone</label><input value={newClientPhone} onChange={e => setNewClientPhone(e.target.value)} /></div>
</div>
)}
<div className="field"><label>Class</label><select value={newApptServiceId} onChange={e => setNewApptServiceId(e.target.value)}>{services.map(s => <option key={s.id} value={s.id}>{s.name} (${Number(s.price).toFixed(0)})</option>)}{services.length === 0 && <option value="">Add a class first</option>}</select></div>
{addApptError && <div className="error-msg">{addApptError}</div>}
<div style={{display:'flex', gap:10, justifyContent:'flex-end'}}>
<button className="btn btn-outline" onClick={() => { setShowAddAppt(false); setAddApptError(''); }}>Cancel</button>
<button className="btn btn-solid" disabled={!services.length} onClick={addManualAppt}>Add booking</button>
</div>
</div>
)}
<table>
<thead><tr><th>Date</th><th>Time</th><th>Class</th><th>Client</th><th>Price</th><th>Status</th></tr></thead>
<tbody>
{rows.map(r => (
<tr key={r.id}><td>{r.appointment_date}</td><td>{r.appointment_time}</td><td>{r.service_name}</td><td>{clientName(r.client_id)}</td><td>${Number(r.price).toFixed(0)}</td><td>{r.status}</td></tr>
))}
{rows.length === 0 && <tr><td colSpan={6}>No bookings yet.</td></tr>}
</tbody>
</table>
</>
);
}

function BookingSettings({ studio }) {
const [settings, setSettings] = useState(null);
const [blocked, setBlocked] = useState([]);
const [showAddBlock, setShowAddBlock] = useState(false);
const [newBlockDate, setNewBlockDate] = useState('');
const [newBlockNote, setNewBlockNote] = useState('Studio closed');
const [depositAmt, setDepositAmt] = useState('');
const [bankName, setBankName] = useState('');
const [bankBsb, setBankBsb] = useState('');
const [bankAccount, setBankAccount] = useState('');
const [confirmationNote, setConfirmationNote] = useState('');

async function load() {
const { data: bs } = await supabase.from('booking_settings').select('*').eq('studio_id', studio.id).maybeSingle();
setSettings(bs);
setDepositAmt(bs?.deposit_amount || '');
setBankName(bs?.bank_name || '');
setBankBsb(bs?.bank_bsb || '');
setBankAccount(bs?.bank_account || '');
setConfirmationNote(bs?.confirmation_note || '');
const { data: bd } = await supabase.from('blocked_dates').select('*').eq('studio_id', studio.id).order('date');
setBlocked(bd || []);
}
useEffect(() => { load(); }, [studio]);

async function setSlotLength(mins) {
await supabase.from('booking_settings').update({ slot_length_mins: mins }).eq('studio_id', studio.id);
setSettings({ ...settings, slot_length_mins: mins });
}

async function saveDepositFields() {
await supabase.from('booking_settings').update({
deposit_amount: depositAmt === '' ? 0 : Number(depositAmt),
bank_name: bankName || null,
bank_bsb: bankBsb || null,
bank_account: bankAccount || null,
confirmation_note: confirmationNote || null,
}).eq('studio_id', studio.id);
load();
}

async function toggleDeposit() {
const turningOn = !(settings?.deposit_amount > 0);
if (!turningOn) {
await supabase.from('booking_settings').update({ deposit_amount: 0 }).eq('studio_id', studio.id);
load();
} else {
setDepositAmt(depositAmt || '15');
}
}

async function confirmAddBlocked() {
if (!newBlockDate) return;
await supabase.from('blocked_dates').insert({ studio_id: studio.id, date: newBlockDate, note: newBlockNote || 'Studio closed' });
setNewBlockDate(''); setNewBlockNote('Studio closed'); setShowAddBlock(false);
load();
}
async function removeBlocked(id) {
await supabase.from('blocked_dates').delete().eq('id', id);
load();
}
function formatDate(iso) {
const d = new Date(iso + 'T00:00:00');
if (isNaN(d)) return iso;
return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

const depositOn = settings?.deposit_amount > 0;
const slotOptions = [15, 30, 45, 60, 90];
const slotLabels = { 15: '15m', 30: '30m', 45: '45m', 60: '1hr', 90: '1h30' };

if (!settings) return null;

return (
<>
<div className="page-head"><span className="eyebrow">Booking Settings</span><h1>Configure how clients book</h1></div>

<div className="settings-card">
<div className="settings-card-head">⏱ Time slot length</div>
<div className="slot-options">
{slotOptions.map(opt => (
<button key={opt} className={'slot-pill' + (settings.slot_length_mins === opt ? ' selected' : '')} onClick={() => setSlotLength(opt)}>{slotLabels[opt]}</button>
))}
</div>
</div>

<div className="settings-card">
<div className="settings-card-head-row">
<span className="settings-card-head">🚫 Blocked dates</span>
<button className="btn btn-solid btn-sm" onClick={() => setShowAddBlock(true)}>+ Block</button>
</div>
{showAddBlock && (
<div className="manual-form" style={{marginBottom:16}}>
<div className="two-col">
<div className="field"><label>Date</label><input type="date" value={newBlockDate} onChange={e=>setNewBlockDate(e.target.value)} /></div>
<div className="field"><label>Reason (optional)</label><input type="text" value={newBlockNote} onChange={e=>setNewBlockNote(e.target.value)} placeholder="e.g. Studio closed" /></div>
</div>
<div className="bk-row" style={{marginTop:14}}>
<button className="btn btn-outline" onClick={() => { setShowAddBlock(false); setNewBlockDate(''); }}>Cancel</button>
<button className="btn btn-solid" disabled={!newBlockDate} onClick={confirmAddBlocked}>Add blocked date</button>
</div>
</div>
)}
{blocked.map(b => (
<div className="blocked-row" key={b.id}>
<div><strong>{formatDate(b.date)}</strong><div className="blocked-note">{b.note}</div></div>
<button className="icon-btn" onClick={() => removeBlocked(b.id)} title="Remove">×</button>
</div>
))}
{blocked.length === 0 && <p className="sub" style={{margin:0}}>No blocked dates.</p>}
</div>

<div className="settings-card">
<div className="settings-card-head">💰 Deposit &amp; bank details</div>
<label className="toggle-row">
<span className={'toggle-switch' + (depositOn ? ' on' : '')} onClick={toggleDeposit}>
<span className="toggle-knob"></span>
</span>
Request a deposit
</label>
{depositOn && (
<div className="settings-fields">
<div className="field"><label>Deposit amount ($)</label><input value={depositAmt} onChange={e=>setDepositAmt(e.target.value)} onBlur={saveDepositFields} type="number" /></div>
<div className="field"><label>Account name</label><input value={bankName} onChange={e=>setBankName(e.target.value)} onBlur={saveDepositFields} /></div>
<div className="two-col">
<div className="field"><label>BSB</label><input value={bankBsb} onChange={e=>setBankBsb(e.target.value)} onBlur={saveDepositFields} /></div>
<div className="field"><label>Account No.</label><input value={bankAccount} onChange={e=>setBankAccount(e.target.value)} onBlur={saveDepositFields} /></div>
</div>
<div className="field"><label>Custom message</label><textarea rows="2" value={confirmationNote} onChange={e=>setConfirmationNote(e.target.value)} onBlur={saveDepositFields} /></div>
</div>
)}
</div>
</>
);
}

function Clients({ studio }) {
const [rows, setRows] = useState([]);
const [name, setName] = useState('');
const [phone, setPhone] = useState('');
const [email, setEmail] = useState('');
const [notes, setNotes] = useState('');
const [editingId, setEditingId] = useState(null);
const [editName, setEditName] = useState('');
const [editPhone, setEditPhone] = useState('');
const [editEmail, setEditEmail] = useState('');
const [editNotes, setEditNotes] = useState('');

async function load() {
const { data } = await supabase.from('clients').select('*').eq('studio_id', studio.id).order('created_at', { ascending: false });
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addClient() {
if (!name) return;
await supabase.from('clients').insert({ studio_id: studio.id, name, phone: phone || null, email: email || null, notes: notes || null });
setName(''); setPhone(''); setEmail(''); setNotes('');
load();
}

function startEdit(r) {
setEditingId(r.id);
setEditName(r.name || '');
setEditPhone(r.phone || '');
setEditEmail(r.email || '');
setEditNotes(r.notes || '');
}
function cancelEdit() {
setEditingId(null);
}
async function saveEdit(id) {
await supabase.from('clients').update({ name: editName, phone: editPhone || null, email: editEmail || null, notes: editNotes || null }).eq('id', id);
setEditingId(null);
load();
}
async function removeClient(id) {
await supabase.from('clients').delete().eq('id', id);
load();
}

return (
<>
<div className="page-head"><span className="eyebrow">Clients</span><h1>Every client, one record</h1></div>
<div className="inline-form">
<input type="text" placeholder="Full name" value={name} onChange={e => setName(e.target.value)} />
<input type="text" placeholder="Phone" value={phone} onChange={e => setPhone(e.target.value)} style={{maxWidth:160}} />
<input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} style={{maxWidth:200}} />
<input type="text" placeholder="Notes" value={notes} onChange={e => setNotes(e.target.value)} style={{maxWidth:200}} />
<button className="btn btn-solid" disabled={!name} onClick={addClient}>Add</button>
</div>
<table>
<thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Notes</th><th></th></tr></thead>
<tbody>
{rows.map(r => editingId === r.id ? (
<tr key={r.id}>
<td><input value={editName} onChange={e => setEditName(e.target.value)} /></td>
<td><input value={editPhone} onChange={e => setEditPhone(e.target.value)} /></td>
<td><input value={editEmail} onChange={e => setEditEmail(e.target.value)} /></td>
<td><input value={editNotes} onChange={e => setEditNotes(e.target.value)} /></td>
<td style={{whiteSpace:'nowrap'}}>
<button className="btn btn-solid btn-sm" onClick={() => saveEdit(r.id)}>Save</button>
<button className="btn btn-outline btn-sm" style={{marginLeft:6}} onClick={cancelEdit}>Cancel</button>
</td>
</tr>
) : (
<tr key={r.id}>
<td>{r.name}</td><td>{r.phone}</td><td>{r.email}</td><td>{r.notes}</td>
<td style={{whiteSpace:'nowrap'}}>
<button className="icon-btn" title="Edit" onClick={() => startEdit(r)}>✎</button>
<button className="icon-btn" title="Delete" onClick={() => removeClient(r.id)}>×</button>
</td>
</tr>
))}
{rows.length === 0 && <tr><td colSpan={5}>No clients yet.</td></tr>}
</tbody>
</table>
</>
);
}

function Finance({ studio }) {
const [rows, setRows] = useState([]);
const [type, setType] = useState('income');
const [category, setCategory] = useState('');
const [amount, setAmount] = useState('');
const [filterStart, setFilterStart] = useState('');
const [filterEnd, setFilterEnd] = useState('');

async function load() {
const { data } = await supabase.from('transactions').select('*').eq('studio_id', studio.id).order('created_at', { ascending: false });
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addEntry() {
if (!category || !amount) return;
await supabase.from('transactions').insert({ studio_id: studio.id, type, category, amount: Number(amount) });
setCategory(''); setAmount('');
load();
}

const filteredRows = rows.filter(r => {
if (!filterStart && !filterEnd) return true;
const d = new Date(r.created_at);
if (filterStart && d < new Date(filterStart)) return false;
if (filterEnd && d > new Date(filterEnd + 'T23:59:59')) return false;
return true;
});
const total = filteredRows.reduce((sum, t) => sum + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)), 0);

function exportCSV() {
const header = ['Date', 'Description', 'Amount'];
const csvRows = [header, ...filteredRows.map(r => [
new Date(r.created_at).toLocaleDateString('en-AU'),
r.category,
(r.type === 'income' ? '' : '-') + Number(r.amount).toFixed(2)
])];
const csv = csvRows.map(row => row.map(cell => '"' + String(cell).replace(/"/g, '""') + '"').join(',')).join('\n');
const blob = new Blob([csv], { type: 'text/csv' });
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url; a.download = 'income-expenses.csv';
document.body.appendChild(a); a.click(); document.body.removeChild(a);
URL.revokeObjectURL(url);
}

return (
<>
<div className="page-head"><span className="eyebrow">Income &amp; Expenses</span><h1>See your real profit</h1></div>
<div className="inline-form">
<select value={type} onChange={e => setType(e.target.value)}>
<option value="income">Income</option>
<option value="expense">Expense</option>
</select>
<input type="text" placeholder="Description, e.g. Rent" value={category} onChange={e => setCategory(e.target.value)} />
<input type="number" placeholder="Amount" value={amount} onChange={e => setAmount(e.target.value)} style={{maxWidth:120}} />
<button className="btn btn-solid" onClick={addEntry}>Add entry</button>
</div>
<div className="inline-form" style={{marginTop:10}}>
<label style={{fontSize:'0.8rem', color:'var(--body-soft)'}}>From</label>
<input type="date" value={filterStart} onChange={e=>setFilterStart(e.target.value)} />
<label style={{fontSize:'0.8rem', color:'var(--body-soft)'}}>To</label>
<input type="date" value={filterEnd} onChange={e=>setFilterEnd(e.target.value)} />
{(filterStart || filterEnd) && <button className="btn btn-outline" onClick={() => { setFilterStart(''); setFilterEnd(''); }}>Clear filter</button>}
<button className="btn btn-outline" onClick={exportCSV}>Export CSV</button>
</div>
<table>
<thead><tr><th>Date</th><th>Description</th><th>Amount</th></tr></thead>
<tbody>
{filteredRows.map(r => (
<tr key={r.id}><td>{new Date(r.created_at).toLocaleDateString('en-AU')}</td><td>{r.category}</td>
<td className={r.type === 'income' ? 'amt-in' : 'amt-out'}>{r.type === 'income' ? '+' : '−'}${Number(r.amount).toFixed(0)}</td></tr>
))}
</tbody>
</table>
<div className="stat-grid" style={{marginTop:18, marginBottom:0}}>
<div className="stat"><div className="num">${total.toFixed(0)}</div><div className="lbl">Net total</div></div>
</div>
</>
);
}

function PriceList({ studio }) {
const [rows, setRows] = useState([]);
const [name, setName] = useState('');
const [price, setPrice] = useState('');
const [duration, setDuration] = useState('');
const [editing, setEditing] = useState(false);

async function load() {
const { data } = await supabase.from('services').select('*').eq('studio_id', studio.id).order('sort_order');
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addService() {
if (!name || !price) return;
await supabase.from('services').insert({ studio_id: studio.id, name, price: Number(price), duration_mins: duration ? Number(duration) : null });
setName(''); setPrice(''); setDuration('');
load();
}

async function removeService(id) {
await supabase.from('services').delete().eq('id', id);
load();
}

return (
<>
<div className="page-head" style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start'}}>
<div><span className="eyebrow">Price list</span><h1>Your classes &amp; packages</h1></div>
<button className="btn btn-outline" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
</div>
<div className="inline-form">
<input type="text" placeholder="Class or package name" value={name} onChange={e => setName(e.target.value)} />
<input type="number" placeholder="Duration (mins)" value={duration} onChange={e => setDuration(e.target.value)} style={{maxWidth:160}} />
<input type="number" placeholder="Price" value={price} onChange={e => setPrice(e.target.value)} style={{maxWidth:120}} />
<button className="btn btn-solid" onClick={addService}>Add</button>
</div>
<div className="toolbar"><button className="btn btn-outline" onClick={() => window.print()}>Print price list</button></div>
<div className="price-sheet">
<h2 style={{fontFamily:'var(--fd)', fontStyle:'italic', marginBottom:20}}>{studio.name}</h2>
{rows.map(r => (
<div className="price-row" key={r.id} style={{display:'flex', alignItems:'center', justifyContent:'space-between'}}>
<div><div className="pname">{r.name}</div>{r.duration_mins && <span className="pmeta">{r.duration_mins} min</span>}</div>
<div style={{display:'flex', alignItems:'center', gap:12}}>
<div className="pval">${Number(r.price).toFixed(0)}</div>
{editing && <button className="icon-btn" onClick={() => removeService(r.id)} title="Delete">×</button>}
</div>
</div>
))}
{rows.length === 0 && <p className="sub">No services yet — add one above.</p>}
</div>
</>
);
}

function Todo({ studio }) {
const [rows, setRows] = useState([]);
const [text, setText] = useState('');

async function load() {
const { data } = await supabase.from('todos').select('*').eq('studio_id', studio.id).order('created_at');
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addTodo() {
if (!text) return;
await supabase.from('todos').insert({ studio_id: studio.id, text });
setText('');
load();
}
async function toggle(row) {
await supabase.from('todos').update({ done: !row.done }).eq('id', row.id);
load();
}

return (
<>
<div className="page-head"><span className="eyebrow">To-do</span><h1>The small stuff, tracked</h1></div>
<div className="inline-form">
<input type="text" placeholder="Add a task" value={text} onChange={e => setText(e.target.value)} />
<button className="btn btn-solid" onClick={addTodo}>Add task</button>
</div>
<div className="todo-list">
{rows.map(r => (
<div className={'todo-item' + (r.done ? ' done' : '')} key={r.id}>
<input type="checkbox" checked={r.done} onChange={() => toggle(r)} /><span style={{flex:1}}>{r.text}</span>
<span style={{fontSize:'0.75rem', color:'var(--body-soft)', flexShrink:0, marginLeft:10}}>{new Date(r.created_at).toLocaleDateString('en-AU')}</span>
</div>
))}
{rows.length === 0 && <div className="todo-item">Nothing to do yet.</div>}
</div>
</>
);
}

function Stock({ studio }) {
const [rows, setRows] = useState([]);
const [name, setName] = useState('');
const [qty, setQty] = useState('');
const [reorderAt, setReorderAt] = useState('');

async function load() {
const { data } = await supabase.from('stock_items').select('*').eq('studio_id', studio.id).order('name');
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addItem() {
if (!name) return;
await supabase.from('stock_items').insert({ studio_id: studio.id, name, qty: Number(qty) || 0, reorder_at: Number(reorderAt) || 0 });
setName(''); setQty(''); setReorderAt('');
load();
}

return (
<>
<div className="page-head"><span className="eyebrow">Stock</span><h1>Know what's running low</h1></div>
<div className="inline-form">
<input type="text" placeholder="Item name" value={name} onChange={e => setName(e.target.value)} />
<input type="number" placeholder="Qty on hand" value={qty} onChange={e => setQty(e.target.value)} style={{maxWidth:140}} />
<input type="number" placeholder="Reorder at" value={reorderAt} onChange={e => setReorderAt(e.target.value)} style={{maxWidth:140}} />
<button className="btn btn-solid" onClick={addItem}>Add item</button>
</div>
<table>
<thead><tr><th>Item</th><th>On hand</th><th>Reorder at</th><th>Status</th></tr></thead>
<tbody>
{rows.map(r => (
<tr key={r.id}>
<td>{r.name}</td><td>{r.qty}</td><td>{r.reorder_at}</td>
<td><span className={'tag ' + (r.qty <= r.reorder_at ? 'low' : 'ok')}>{r.qty <= r.reorder_at ? 'Low' : 'OK'}</span></td>
</tr>
))}
{rows.length === 0 && <tr><td colSpan={4}>No stock items yet.</td></tr>}
</tbody>
</table>
</>
);
}

function Support({ studio, session }) {
const CPA_TOPICS = ['Bookkeeping', 'Payroll', 'Tax return', 'Business advice'];
const [tab, setTab] = useState('cpa');
const [name, setName] = useState('');
const [email, setEmail] = useState((session && session.user && session.user.email) || '');
const [phone, setPhone] = useState('');
const [topics, setTopics] = useState([]);
const [message, setMessage] = useState('');
const [urgent, setUrgent] = useState(false);
const [sent, setSent] = useState(false);
const [sending, setSending] = useState(false);

function toggleTopic(t) {
setTopics(topics.includes(t) ? topics.filter(x => x !== t) : [...topics, t]);
}

async function send() {
setSending(true);
const payload = tab === 'cpa'
? { type: 'cpa', topics, message, studioName: studio.name, clientName: name, clientEmail: email, clientPhone: phone }
: { type: 'it', message, urgent, studioName: studio.name, clientName: name, clientEmail: email, clientPhone: phone };
try {
await fetch('/api/send-support', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
} catch (e) {}
setSending(false);
setSent(true);
}

if (sent) {
return (
<>
<div className="page-head"><span className="eyebrow">Support</span><h1>Get help</h1></div>
<div className="settings-card">
<div className="settings-card-head">Request sent!</div>
<p className="sub">We'll get back to you within 1–2 business days.</p>
<button className="btn btn-outline" onClick={() => { setSent(false); setMessage(''); setTopics([]); setUrgent(false); }}>Send another request</button>
</div>
</>
);
}

return (
<>
<div className="page-head"><span className="eyebrow">Support</span><h1>Get help</h1></div>

<div style={{display:'flex', gap:10, marginBottom:16}}>
<button className={'btn ' + (tab === 'cpa' ? 'btn-solid' : 'btn-outline')} onClick={() => setTab('cpa')}>📊 Business Support</button>
<button className={'btn ' + (tab === 'it' ? 'btn-solid' : 'btn-outline')} onClick={() => setTab('it')}>🛠 IT Support</button>
</div>

{tab === 'cpa' && (
<div className="settings-card">
<p className="sub" style={{marginTop:0}}>We can refer you to a registered professional for bookkeeping, payroll, or tax support. Select what you need below.</p>
<div style={{display:'flex', flexWrap:'wrap', gap:10, margin:'12px 0'}}>
{CPA_TOPICS.map(t => (
<label key={t} style={{display:'flex', alignItems:'center', gap:6, fontSize:'0.85rem'}}>
<input type="checkbox" checked={topics.includes(t)} onChange={() => toggleTopic(t)} />{t}
</label>
))}
</div>
<div className="field"><label>Your name</label><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Sarah Chen" /></div>
<div className="field"><label>Your email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
<div className="field"><label>Your phone</label><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0412 345 678" /></div>
<div className="field"><label>Details (optional)</label><textarea rows="3" value={message} onChange={e => setMessage(e.target.value)} /></div>
<button className="btn btn-solid" style={{opacity: topics.length ? 1 : 0.4}} disabled={!topics.length || sending} onClick={send}>{sending ? 'Sending…' : 'Send Request'}</button>
</div>
)}

{tab === 'it' && (
<div className="settings-card">
<p className="sub" style={{marginTop:0}}>Having trouble with the app? Tell us what's going on and we'll help you sort it out.</p>
<div className="field"><label>Your name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
<div className="field"><label>Your email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
<div className="field"><label>Your phone</label><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} /></div>
<div className="field"><label>What's wrong?</label><textarea rows="4" value={message} onChange={e => setMessage(e.target.value)} /></div>
<label style={{display:'flex', alignItems:'center', gap:6, fontSize:'0.85rem', marginBottom:14}}>
<input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)} />This is urgent — my studio's operations are affected
</label>
<button className="btn btn-solid" style={{opacity: message ? 1 : 0.4}} disabled={!message || sending} onClick={send}>{sending ? 'Sending…' : 'Send to IT Support →'}</button>
</div>
)}
</>
);
}
