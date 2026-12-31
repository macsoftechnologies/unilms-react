import React, { useEffect, useState } from 'react';
import learningActivitiesService from '../../../services/learningActivities.service';
import { PeerTeachingList } from '../../../components/LearningActivityFields';

// Teaching methods Phase 2: the student's groups and peer teaching record.
const LmsMyGroups = () => {
  const [groups, setGroups] = useState(null);

  useEffect(() => {
    learningActivitiesService.myGroups()
      .then((list) => setGroups(Array.isArray(list) ? list : []))
      .catch(() => setGroups([]));
  }, []);

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '24px 16px' }}>
      <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 4px' }}>
        <i className="fa-solid fa-people-group me-2" style={{ color: 'var(--c-brand)' }}></i>My Groups
      </h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '0 0 18px' }}>Groups your teachers put you in for group work, and the classes you taught your classmates.</p>

      <div className="card" style={{ padding: '18px', borderRadius: '14px', marginBottom: '18px' }}>
        {groups === null ? (
          <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Loading…</div>
        ) : groups.length === 0 ? (
          <div style={{ fontSize: '13px', color: 'var(--text-muted)' }} data-testid="no-groups">You are not in any group yet.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
            {groups.map((g) => (
              <div key={g.groupId} style={{ border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '12px 14px' }} data-testid="my-group">
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-brand)' }}>{g.subject ? `${g.subject.code} ${g.subject.name}` : ''}</div>
                <div style={{ fontWeight: 700, fontSize: '14px', margin: '2px 0' }}>{g.groupName}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>{g.groupSetName}</div>
                {g.members.map((m) => (
                  <div key={m.id} style={{ fontSize: '12.5px', fontWeight: m.isMe ? 700 : 400 }}>
                    {m.rollNumber} {m.name}{m.isMe ? ' (you)' : ''}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ padding: '18px', borderRadius: '14px' }}>
        <PeerTeachingList />
      </div>
    </div>
  );
};

export default LmsMyGroups;
