import React, { useState } from 'react';
import DOMPurify from 'dompurify';
import { hubspotService } from '../../services/hubspotService';
import './TaskCard.css';

interface Task {
  id: string;
  content: string;
  category: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

interface TaskCardProps {
  clientName: string;
  hubspotId: string;
  tasks: Task[];
  health: number;
  arr: string;
  onTasksUpdate: () => void;
  onClientClick: (clientName: string) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({ 
  clientName, 
  hubspotId, 
  tasks, 
  health, 
  arr,
  onTasksUpdate,
  onClientClick 
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskContent, setNewTaskContent] = useState('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Helper function to strip HTML tags for preview
  const stripHtml = (html: string) => {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  };

  // Extract just the description from task HTML content
  const extractTaskDescription = (html: string) => {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    
    // Try to find the Description section
    const h2Elements = tmp.getElementsByTagName('h2');
    for (let i = 0; i < h2Elements.length; i++) {
      if (h2Elements[i].textContent === 'Description') {
        // Get the next sibling which should be the description content
        let nextElement = h2Elements[i].nextElementSibling;
        if (nextElement) {
          return nextElement.textContent || '';
        }
      }
    }
    
    // Fallback: try to extract content after "Description" in the text
    const fullText = stripHtml(html);
    const descMatch = fullText.match(/Description\s*(.+?)(?:Status:|Attachments|$)/s);
    if (descMatch && descMatch[1]) {
      return descMatch[1].trim();
    }
    
    // Final fallback: return first meaningful part of content
    return fullText.substring(0, 100) + (fullText.length > 100 ? '...' : '');
  };

  // Extract priority level from task HTML content
  const extractTaskPriority = (html: string): { level: string; color: string } => {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    
    // Look for priority in the HTML structure
    const paragraphs = tmp.getElementsByTagName('p');
    for (let i = 0; i < paragraphs.length; i++) {
      const pText = paragraphs[i].textContent || '';
      if (pText.includes('Priority:')) {
        // Find the span element within this paragraph
        const spans = paragraphs[i].getElementsByTagName('span');
        for (let j = 0; j < spans.length; j++) {
          const span = spans[j];
          const style = span.getAttribute('style') || '';
          if (style.includes('color:')) {
            const priority = span.textContent?.trim() || '';
            const colorMatch = style.match(/color:\s*([^;]+)/);
            const color = colorMatch ? colorMatch[1].trim() : '#666';
            return { level: priority, color };
          }
        }
      }
    }
    
    // Fallback: try to extract from text with more precise regex
    const fullText = stripHtml(html);
    const priorityMatch = fullText.match(/Priority:\s*(Low|Medium|High|Urgent)/);
    if (priorityMatch && priorityMatch[1]) {
      const priority = priorityMatch[1];
      // Default colors based on common priority levels
      const colors: { [key: string]: string } = {
        'Low': '#10b981',
        'Medium': '#f59e0b',
        'High': '#ef4444',
        'Urgent': '#dc2626'
      };
      return { level: priority, color: colors[priority] || '#666' };
    }
    
    return { level: '', color: '#666' };
  };

  // Sanitize HTML for safe rendering
  const sanitizeHtml = (html: string) => {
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

  const handleAddTask = async () => {
    if (!newTaskContent.trim()) return;
    
    setIsLoading(true);
    try {
      await hubspotService.createNote(hubspotId, newTaskContent, 'task');
      setNewTaskContent('');
      setIsAddingTask(false);
      
      // Update parent component with new task (no need to refetch)
      onTasksUpdate(); // This will now just trigger a re-render, not a refetch
    } catch (error) {
      console.error('Failed to add task:', error);
      alert('Failed to add task');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateTask = async (taskId: string) => {
    if (!editingContent.trim()) return;
    
    setIsLoading(true);
    try {
      await hubspotService.updateNote(taskId, editingContent, 'task', hubspotId);
      setEditingTaskId(null);
      setEditingContent('');
      onTasksUpdate(); // This will now just trigger a re-render, not a refetch
    } catch (error) {
      console.error('Failed to update task:', error);
      alert('Failed to update task');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;
    
    setIsLoading(true);
    try {
      await hubspotService.deleteNote(taskId, hubspotId);
      onTasksUpdate(); // This will now just trigger a re-render, not a refetch
    } catch (error) {
      console.error('Failed to delete task:', error);
      alert('Failed to delete task');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMarkAsDone = async (taskId: string, currentContent: string) => {
    setIsLoading(true);
    try {
      // The content might be HTML, so we need to handle it carefully
      let updatedContent = currentContent;
      
      // Check if content already starts with [completed]
      if (updatedContent.match(/^\[completed\]/i)) {
        alert('This task is already marked as completed');
        return;
      }
      
      // Replace [task] with [completed] only at the very beginning
      if (updatedContent.match(/^\[task\]/i)) {
        updatedContent = updatedContent.replace(/^\[task\]/i, '[completed]');
      } else if (!updatedContent.startsWith('[')) {
        // If it doesn't start with any bracket tag, add [completed] prefix
        updatedContent = '[completed] ' + updatedContent;
      }
      
      // Add completion timestamp with proper HTML formatting if content is HTML
      const completedDate = new Date().toLocaleDateString();
      const completionNote = `<br><br>✅ Marked as completed on ${completedDate}`;
      
      // Check if content appears to be HTML (contains HTML tags)
      if (currentContent.includes('<') && currentContent.includes('>')) {
        updatedContent += completionNote;
      } else {
        updatedContent += `\n\n✅ Marked as completed on ${completedDate}`;
      }
      
      await hubspotService.updateNote(taskId, updatedContent, 'completed', hubspotId);
      onTasksUpdate(); // This will trigger parent to refresh
    } catch (error) {
      console.error('Failed to mark task as done:', error);
      alert('Failed to mark task as done');
    } finally {
      setIsLoading(false);
    }
  };

  const getHealthColor = (score: number) => {
    if (score >= 80) return 'health-good';
    if (score >= 60) return 'health-warning';
    return 'health-critical';
  };

  return (
    <div className={`task-card ${isExpanded ? 'expanded' : ''}`}>
      <div className="task-card-header">
        <h4 
          className="client-name-link"
          onClick={(e) => {
            e.stopPropagation();
            onClientClick(clientName);
          }}
        >
          {clientName}
        </h4>
        <div className="task-card-info">
          <span className={`health-badge ${getHealthColor(health)}`}>
            {health}
          </span>
          <span className="arr-value">{arr}</span>
          <span className="task-count">{tasks.length} task{tasks.length !== 1 ? 's' : ''}</span>
        </div>
      </div>
      
      <div className="task-card-content">
        {/* Quick preview when collapsed */}
        {!isExpanded && tasks.length > 0 && (
          <div 
            className="task-preview clickable"
            onClick={() => setIsExpanded(true)}
          >
            <div className="task-item preview">
              {(() => {
                const priority = extractTaskPriority(tasks[0].content);
                const description = extractTaskDescription(tasks[0].content);
                // Truncate description to max 80 characters
                const truncatedDesc = description.length > 80 
                  ? description.substring(0, 80) + '...' 
                  : description;
                
                // Convert hex color to rgba for background
                const hexToRgba = (hex: string, alpha: number) => {
                  const r = parseInt(hex.slice(1, 3), 16);
                  const g = parseInt(hex.slice(3, 5), 16);
                  const b = parseInt(hex.slice(5, 7), 16);
                  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
                };
                
                return (
                  <div className="task-preview-content">
                    {priority.level && (
                      <div className="task-priority-badge" style={{ 
                        backgroundColor: hexToRgba(priority.color, 0.15),
                        color: priority.color,
                        border: `1px solid ${priority.color}`,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontSize: '11px',
                        fontWeight: '600',
                        flexShrink: 0,
                        alignSelf: 'flex-start'
                      }}>
                        {priority.level}
                      </div>
                    )}
                    <div className="task-description-preview">
                      {truncatedDesc}
                    </div>
                  </div>
                );
              })()}
              {tasks.length > 1 && (
                <div className="more-tasks">+{tasks.length - 1} more</div>
              )}
              <span className="expand-icon-inline">▶</span>
            </div>
          </div>
        )}
        
        {/* Full list when expanded */}
        {isExpanded && (
          <>
            <div className="task-actions">
              <a 
                href={`https://app.hubspot.com/contacts/7615593/record/0-2/${encodeURIComponent(hubspotId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hubspot-link-small"
              >
                View in HubSpot →
              </a>
              <div className="task-actions-right">
                <button 
                  className="add-task-btn"
                  onClick={() => setIsAddingTask(true)}
                  disabled={isLoading}
                >
                  + Add Task
                </button>
                <button 
                  className="collapse-btn"
                  onClick={() => setIsExpanded(false)}
                  title="Collapse"
                >
                  ▼
                </button>
              </div>
            </div>
            
            {/* Add new task form */}
            {isAddingTask && (
              <div className="add-task-form">
                <textarea
                  placeholder="Enter task description..."
                  value={newTaskContent}
                  onChange={(e) => setNewTaskContent(e.target.value)}
                  disabled={isLoading}
                  autoFocus
                />
                <div className="form-actions">
                  <button 
                    onClick={handleAddTask} 
                    disabled={isLoading || !newTaskContent.trim()}
                    className="save-btn"
                  >
                    Save
                  </button>
                  <button 
                    onClick={() => {
                      setIsAddingTask(false);
                      setNewTaskContent('');
                    }}
                    disabled={isLoading}
                    className="cancel-btn"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            
            {/* Task list */}
            <div className="task-list-full">
              {tasks.map((task) => (
                <div key={task.id} className="task-item">
                  {editingTaskId === task.id ? (
                    <div className="edit-task-form">
                      <textarea
                        value={editingContent}
                        onChange={(e) => setEditingContent(e.target.value)}
                        disabled={isLoading}
                        autoFocus
                      />
                      <div className="form-actions">
                        <button 
                          onClick={() => handleUpdateTask(task.id)}
                          disabled={isLoading || !editingContent.trim()}
                          className="save-btn"
                        >
                          Save
                        </button>
                        <button 
                          onClick={() => {
                            setEditingTaskId(null);
                            setEditingContent('');
                          }}
                          disabled={isLoading}
                          className="cancel-btn"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div 
                        className="task-content task-html-content"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(task.content) }}
                      />
                      <div className="task-meta">
                        <span className="task-date">
                          {new Date(task.createdAt).toLocaleDateString()}
                        </span>
                        <div className="task-actions-inline">
                          <button 
                            onClick={() => handleMarkAsDone(task.id, task.content)}
                            disabled={isLoading}
                            className="done-btn"
                            title="Mark as done"
                          >
                            ✅
                          </button>
                          <button 
                            onClick={() => {
                              setEditingTaskId(task.id);
                              setEditingContent(stripHtml(task.content));
                            }}
                            disabled={isLoading}
                            className="edit-btn"
                            title="Edit task"
                          >
                            ✏️
                          </button>
                          <button 
                            onClick={() => handleDeleteTask(task.id)}
                            disabled={isLoading}
                            className="delete-btn"
                            title="Delete task"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ))}
              
              {tasks.length === 0 && (
                <div className="no-tasks-message">
                  No tasks yet. Click "Add Task" to create one.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};