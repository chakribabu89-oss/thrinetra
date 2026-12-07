import { BadgeCheck, HeartHandshake, Phone, Plus, ShieldCheck, Trash2, UserRoundCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { Modal, StatusPill } from '../components/UI';
import { useApp } from '../context/AppContext';

export default function Contacts() {
  const { contacts, addContact, removeContact, showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('Family');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '');
    if (!name.trim()) return setError('Please enter the contact name.');
    if (cleanPhone.length !== 10) return setError('Enter a valid 10-digit Indian mobile number.');
    setError('');
    const added = await addContact({ name: name.trim(), phone: cleanPhone, relationship });
    if (!added) return;
    setOpen(false);
    setName(''); setPhone(''); setError('');
  };

  return (
    <div className="screen">
      <ScreenHeader title="Trusted contacts" subtitle="Your first safety circle" back action={<button className="icon-button gold" onClick={() => setOpen(true)} aria-label="Add contact"><Plus size={20} /></button>} />
      <div className="safety-banner">
        <span><ShieldCheck size={25} /></span>
        <div><strong>At least one contact is required</strong><p>SOS alerts are sent to these people first. You can add up to four.</p></div>
      </div>
      <div className="contact-list">
        {contacts.map((contact, index) => (
          <article className="contact-card" key={contact.id}>
            <span className={`avatar avatar-${index % 2 ? 'blue' : 'gold'}`}>{contact.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}{contact.verified && <i><BadgeCheck size={10} /></i>}</span>
            <div className="contact-info"><div><strong>{contact.name}</strong>{contact.verified ? <StatusPill tone="green">Verified</StatusPill> : <StatusPill tone="gold">Verify</StatusPill>}</div><span>{contact.relationship}</span><a href={`tel:+91${contact.phone}`}><Phone size={13} /> +91 {contact.phone}</a></div>
            <div className="contact-actions">
              {!contact.verified && <button onClick={() => showToast('Verification request sent in demo. Confirm the number with your contact.')} aria-label={`Verify ${contact.name}`}><UserRoundCheck size={17} /></button>}
              <button className="danger-icon" onClick={() => removeContact(contact.id)} aria-label={`Remove ${contact.name}`}><Trash2 size={17} /></button>
            </div>
          </article>
        ))}
        {contacts.length === 0 && <div className="empty-state"><HeartHandshake size={34} /><h3>No trusted contacts yet</h3><p>Add someone you trust before using SOS.</p></div>}
      </div>
      {contacts.length < 4 && <button className="add-contact-card" onClick={() => setOpen(true)}><Plus size={22} /><span><strong>Add trusted person</strong><small>{4 - contacts.length} slot{4 - contacts.length === 1 ? '' : 's'} remaining</small></span></button>}
      <div className="notice notice-blue"><ShieldCheck size={18} /><span>Contact details are encrypted in production and are never shown on the Red Flag Board or to nearby members.</span></div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add a trusted contact">
        <form onSubmit={submit} className="stack-form">
          <label className="field"><span>Full name</span><div className="input-wrap"><UserRoundCheck size={18} /><input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Father, Meera Nair" autoFocus /></div></label>
          <label className="field"><span>Mobile number</span><div className="input-wrap"><span className="country-code">+91</span><input value={phone} onChange={(event) => setPhone(event.target.value.replace(/[^\d]/g, '').slice(0, 10))} placeholder="98765 43210" inputMode="tel" /></div></label>
          <label className="field"><span>Relationship</span><div className="input-wrap"><HeartHandshake size={18} /><select value={relationship} onChange={(event) => setRelationship(event.target.value)}><option>Family</option><option>CISF colleague</option><option>Friend</option><option>Roommate</option><option>Other</option></select></div></label>
          {error && <div className="form-error">{error}</div>}
          <div className="notice notice-gold"><ShieldCheck size={17} /><span>Ask your contact’s permission before adding them to your emergency circle.</span></div>
          <button className="button button-primary button-full" type="submit"><Plus size={17} /> Add trusted contact</button>
        </form>
      </Modal>
    </div>
  );
}
