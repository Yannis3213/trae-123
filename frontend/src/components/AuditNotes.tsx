'use client';

import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import type { AuditNote } from '../lib/types';
import { ROLE_LABELS } from '../lib/types';
import { MessageSquare, Send, User } from 'lucide-react';

interface AuditNotesProps {
  formId: string;
  role: string;
}

export default function AuditNotes({ formId, role }: AuditNotesProps) {
  const [notes, setNotes] = useState<AuditNote[]>([]);
  const [newNote, setNewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadNotes();
  }, [formId]);

  const loadNotes = async () => {
    try {
      const data = await api.getAuditNotes(formId);
      if (Array.isArray(data)) {
        setNotes(data);
      }
    } catch (e) {
      console.error('加载审核备注失败', e);
    }
  };

  const handleSubmit = async () => {
    if (!newNote.trim()) return;
    setSubmitting(true);
    try {
      await api.addAuditNote(formId, newNote.trim());
      setNewNote('');
      loadNotes();
    } catch (e: any) {
      alert(e.message || '添加备注失败');
    } finally {
      setSubmitting(false);
    }
  };

  const canAddNote = role === 'reviewer' || role === 'approver';

  return (
    <div className="bg-white rounded-xl shadow-sm border border-border p-6">
      <h3 className="font-semibold text-text-primary mb-4 flex items-center gap-2">
        <MessageSquare size={18} className="text-primary" />
        审计备注 ({notes.length})
      </h3>

      {notes.length === 0 ? (
        <p className="text-sm text-text-secondary mb-4">暂无备注</p>
      ) : (
        <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
          {notes.map((note) => (
            <div key={note.id} className="p-3 bg-gray-50 rounded-lg border border-border">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-text-primary flex items-center gap-1">
                  <User size={14} className="text-text-secondary" />
                  {note.author}
                </span>
                <span className="text-xs text-text-secondary">
                  {note.created_at?.slice(0, 16)}
                </span>
              </div>
              <div className="text-xs text-text-secondary mb-1">
                {ROLE_LABELS[note.author_role as keyof typeof ROLE_LABELS] || note.author_role}
              </div>
              <p className="text-sm text-text-primary">{note.content}</p>
            </div>
          ))}
        </div>
      )}

      {canAddNote && (
        <div className="flex gap-2 pt-3 border-t border-border">
          <input
            type="text"
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="添加备注..."
            className="flex-1 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          />
          <button
            onClick={handleSubmit}
            disabled={submitting || !newNote.trim()}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
          >
            <Send size={14} />
            发送
          </button>
        </div>
      )}
    </div>
  );
}
