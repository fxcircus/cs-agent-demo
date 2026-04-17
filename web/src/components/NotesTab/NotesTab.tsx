import React, { useState, useEffect } from 'react';
import DOMPurify from 'dompurify';
import { hubspotService } from '../../services/hubspotService';
import { noteTemplates, formatNoteWithTemplate } from './NoteTemplates';
import { TemplateForm } from './TemplateForm';
import './NotesTab.css';

interface Note {
  id: string;
  content: string;
  rawContent?: string; // Store original HTML content
  timestamp: string;
  author: string;
  category: string;
}

interface NotesTabProps {
  companyId: string;
  companyName: string;
  breachedMetrics?: string; // For auto-populating EBR template
  userName?: string; // User name from Frontegg
  userEmail?: string; // User email from Frontegg
}

export const NotesTab: React.FC<NotesTabProps> = ({ companyId, companyName, breachedMetrics, userName, userEmail }) => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState('general');
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());

  // Helper function to strip HTML tags from content
  const stripHtml = (html: string) => {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  };
  
  // Sanitize and process HTML content for display
  const sanitizeHtml = (html: string) => {
    // Configure DOMPurify to allow safe HTML elements and attributes
    const config = {
      ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'b', 'i', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span'],
      ALLOWED_ATTR: ['href', 'target', 'rel', 'style'],
      ALLOW_DATA_ATTR: false,
      RETURN_DOM: false,
      RETURN_DOM_FRAGMENT: false,
      RETURN_DOM_IMPORT: false,
      FORCE_BODY: true
    };
    
    return DOMPurify.sanitize(html, config);
  };

  useEffect(() => {
    loadNotes();
  }, [companyId]);

  const loadNotes = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Fetch notes for this specific company only
      const notesData = await hubspotService.getNotesForCompany(companyId);
      // Handle both formats: { notes: [...] } and { [companyId]: { notes: [...] } }
      const companyNotes = notesData.notes || notesData[companyId]?.notes || [];
      // Map the backend response to the expected format
      const mappedNotes = companyNotes.map((note: any) => ({
        id: note.id,
        content: stripHtml(note.content), // Plain text for editing
        rawContent: note.content, // Keep original HTML for display
        timestamp: note.createdAt || note.timestamp, // Use createdAt from backend
        author: note.createdBy || note.author || 'HubSpot User',
        category: note.category || 'general'
      }));
      
      // Sort notes by timestamp (newest first)
      mappedNotes.sort((a: Note, b: Note) => {
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      });
      
      setNotes(mappedNotes);
    } catch (err: any) {
      console.error('Failed to load notes:', err);
      if (err.response?.status === 403) {
        setError('Please connect to HubSpot first');
      } else {
        setError('Failed to load notes');
      }
    } finally {
      setIsLoading(false);
    }
  };
  
  const toggleNoteExpansion = (noteId: string) => {
    setExpandedNotes(prev => {
      const newSet = new Set(prev);
      if (newSet.has(noteId)) {
        newSet.delete(noteId);
      } else {
        newSet.add(noteId);
      }
      return newSet;
    });
  };

  const handleTemplateSubmit = async (templateData: any) => {
    setIsSaving(true);
    setError(null);
    try {
      // Get the user name for the Created By field
      const createdBy = userName || userEmail?.split('@')[0] || 'User';
      
      // Format the note using the template with the createdBy info
      const formattedContent = formatNoteWithTemplate(selectedTemplate!, templateData, createdBy);
      
      // Create the note in HubSpot
      await hubspotService.createNote(companyId, formattedContent, selectedTemplate!);
      
      // Reset form state
      setShowTemplateForm(false);
      setSelectedTemplate(null);
      
      // Reload notes to get the latest from HubSpot
      setTimeout(loadNotes, 1000);
    } catch (err: any) {
      console.error('Failed to add note:', err);
      setError('Failed to add note');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    setShowTemplateForm(true);
  };

  const handleCancelTemplate = () => {
    setShowTemplateForm(false);
    setSelectedTemplate(null);
  };

  const handleEditNote = (note: Note) => {
    setEditingNoteId(note.id);
    setEditContent(note.content);
    setEditCategory(note.category);
  };

  const handleSaveEdit = async () => {
    if (!editContent.trim() || !editingNoteId) return;

    setIsSaving(true);
    setError(null);
    try {
      await hubspotService.updateNote(editingNoteId, editContent, editCategory);
      setNotes(notes.map(note => 
        note.id === editingNoteId 
          ? { ...note, content: editContent, category: editCategory }
          : note
      ));
      setEditingNoteId(null);
      setEditContent('');
      setEditCategory('general');
      
      // Reload notes to get the latest from HubSpot
      setTimeout(loadNotes, 1000);
    } catch (err: any) {
      console.error('Failed to update note:', err);
      setError('Failed to update note');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingNoteId(null);
    setEditContent('');
    setEditCategory('general');
  };

  const handleUnmarkAsDone = async (noteId: string, currentContent: string) => {
    setIsSaving(true);
    setError(null);
    try {
      let updatedContent = currentContent;
      
      // Remove [completed] tag and restore [task] tag
      if (updatedContent.match(/^\[completed\]/i)) {
        updatedContent = updatedContent.replace(/^\[completed\]/i, '[task]');
      }
      
      // Remove the completion timestamp if present
      // Look for both HTML and plain text versions
      updatedContent = updatedContent.replace(/<br><br>✅ Marked as completed on \d{1,2}\/\d{1,2}\/\d{4}/g, '');
      updatedContent = updatedContent.replace(/\n\n✅ Marked as completed on \d{1,2}\/\d{1,2}\/\d{4}/g, '');
      
      await hubspotService.updateNote(noteId, updatedContent, 'task');
      
      // Reload notes to get the latest from HubSpot
      setTimeout(loadNotes, 1000);
    } catch (err: any) {
      console.error('Failed to unmark task as done:', err);
      setError('Failed to unmark task as done');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!window.confirm('Are you sure you want to delete this note?')) return;

    setDeletingNoteId(noteId);
    setError(null);
    try {
      await hubspotService.deleteNote(noteId);
      setNotes(notes.filter(note => note.id !== noteId));
    } catch (err: any) {
      console.error('Failed to delete note:', err);
      setError('Failed to delete note');
    } finally {
      setDeletingNoteId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="notes-tab">
        <div className="notes-loading">Loading notes...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="notes-tab">
        <div className="notes-error">
          {error}
          {error.includes('HubSpot') && (
            <button 
              onClick={() => window.location.href = '/settings'} 
              className="connect-hubspot-btn"
            >
              Go to Settings
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="notes-tab">
      <div className="notes-header">
        <h3>Notes for {companyName}</h3>
        <span className="notes-count">{notes.length} notes</span>
      </div>

      {showTemplateForm && selectedTemplate ? (
        <div className="template-form-container">
          <TemplateForm
            template={noteTemplates.find(t => t.id === selectedTemplate)!}
            onSubmit={handleTemplateSubmit}
            onCancel={handleCancelTemplate}
            breachedMetrics={breachedMetrics}
            userName={userName}
            userEmail={userEmail}
          />
        </div>
      ) : (
        <div className="add-note-section">
          <div className="template-selector">
            <h4>Create New Note</h4>
            <div className="template-buttons">
              {noteTemplates.map(template => (
                <button
                  key={template.id}
                  onClick={() => handleTemplateSelect(template.id)}
                  className="template-btn"
                  disabled={isSaving}
                >
                  <span className="template-icon">{template.icon}</span>
                  <span className="template-name">{template.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="notes-list">
        {notes.length === 0 ? (
          <div className="no-notes">
            No notes yet. Add your first note above.
          </div>
        ) : (
          notes.map((note) => {
            const isExpanded = expandedNotes.has(note.id);
            const isLongNote = note.content.length > 300 || (note.rawContent && note.rawContent.length > 400);
            
            return (
            <div key={note.id} className={`note-item note-${note.category} ${isExpanded ? 'expanded' : ''}`}>
              {editingNoteId === note.id ? (
                // Edit mode
                <div className="note-edit-form">
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="category-select"
                  >
                    <option value="task">Task</option>
                    <option value="general">General Note</option>
                    <option value="ebr">Executive Business Review</option>
                    <option value="demo">Demo</option>
                    <option value="poc">Proof of Concept</option>
                  </select>
                  
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="note-input"
                    rows={3}
                  />
                  
                  <div className="edit-actions">
                    <button 
                      onClick={handleSaveEdit}
                      disabled={isSaving || !editContent.trim()}
                      className="save-edit-btn"
                    >
                      {isSaving ? 'Saving...' : 'Save'}
                    </button>
                    <button 
                      onClick={handleCancelEdit}
                      disabled={isSaving}
                      className="cancel-edit-btn"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                // View mode
                <>
                  <div className="note-header">
                    <span className="note-category">{note.category}</span>
                    <div className="note-actions">
                      {/* Show unmark button for completed tasks */}
                      {(note.category === 'completed' || 
                        (note.rawContent && note.rawContent.match(/^\[completed\]/i)) ||
                        (note.content && note.content.match(/^\[completed\]/i))) && (
                        <button 
                          onClick={() => handleUnmarkAsDone(note.id, note.rawContent || note.content)}
                          disabled={isSaving}
                          className="unmark-done-btn"
                          title="Unmark as done - restore to tasks"
                        >
                          ↩️
                        </button>
                      )}
                      <button 
                        onClick={() => handleEditNote(note)}
                        className="edit-note-btn"
                        title="Edit note"
                      >
                        ✏️
                      </button>
                      <button 
                        onClick={() => handleDeleteNote(note.id)}
                        disabled={deletingNoteId === note.id}
                        className="delete-note-btn"
                        title="Delete note"
                      >
                        {deletingNoteId === note.id ? '...' : '🗑️'}
                      </button>
                    </div>
                    <span className="note-date">
                      {new Date(note.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  
                  {/* Render HTML content if available, otherwise plain text */}
                  {note.rawContent ? (
                    <div className="note-content-wrapper">
                      <div 
                        className={`note-content note-html-content ${!isExpanded && isLongNote ? 'collapsed' : ''}`}
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(note.rawContent) }}
                      />
                      {isLongNote && (
                        <button
                          className="expand-toggle"
                          onClick={() => toggleNoteExpansion(note.id)}
                        >
                          {isExpanded ? 'Show less ▴' : 'Show more ▾'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="note-content-wrapper">
                      <div className={`note-content ${!isExpanded && isLongNote ? 'collapsed' : ''}`}>
                        {note.content}
                      </div>
                      {isLongNote && (
                        <button
                          className="expand-toggle"
                          onClick={() => toggleNoteExpansion(note.id)}
                        >
                          {isExpanded ? 'Show less ▴' : 'Show more ▾'}
                        </button>
                      )}
                    </div>
                  )}
                  
                  <div className="note-author">— {note.author}</div>
                </>
              )}
            </div>
          )})
        )}
      </div>
    </div>
  );
};