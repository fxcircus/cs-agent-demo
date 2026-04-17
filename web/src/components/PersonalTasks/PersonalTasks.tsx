import React, { useState, useEffect, useRef } from 'react';
import { personalTasksService } from '../../services/personalTasksService';
import './PersonalTasks.css';

interface PersonalTasksProps {
  csmName: string;
}

interface Task {
  id: string;
  content: string;
  createdAt: string;
  completedAt?: string;
  isCompleted: boolean;
  csmName: string;
}

export const PersonalTasks: React.FC<PersonalTasksProps> = ({ csmName }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskContent, setNewTaskContent] = useState('');
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [showImportExport, setShowImportExport] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load tasks on mount and listen for updates
  useEffect(() => {
    loadTasks();
    
    const handleTasksUpdate = (event: CustomEvent) => {
      if (event.detail.csmName === csmName || event.detail.imported) {
        loadTasks();
      }
    };
    
    window.addEventListener('personal-tasks-updated', handleTasksUpdate as EventListener);
    return () => {
      window.removeEventListener('personal-tasks-updated', handleTasksUpdate as EventListener);
    };
  }, [csmName]);

  const loadTasks = () => {
    const csmTasks = personalTasksService.getTasks(csmName);
    // Sort by creation date, newest first, but keep completed tasks at the bottom
    csmTasks.sort((a, b) => {
      if (a.isCompleted !== b.isCompleted) {
        return a.isCompleted ? 1 : -1;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    setTasks(csmTasks);
  };

  const handleAddTask = () => {
    if (!newTaskContent.trim()) return;
    
    personalTasksService.addTask(newTaskContent.trim(), csmName);
    setNewTaskContent('');
    setIsAddingTask(false);
  };

  const handleToggleComplete = (taskId: string) => {
    personalTasksService.toggleTaskComplete(taskId);
  };

  const handleDeleteTask = (taskId: string) => {
    if (window.confirm('Delete this task?')) {
      personalTasksService.deleteTask(taskId);
    }
  };

  const handleUpdateTask = (taskId: string) => {
    if (!editContent.trim()) return;
    
    personalTasksService.updateTask(taskId, { content: editContent.trim() });
    setEditingTaskId(null);
    setEditContent('');
  };

  const handleExportJSON = () => {
    const json = personalTasksService.exportTasks(csmName);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `personal-tasks-${csmName}-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    const csv = personalTasksService.exportTasksAsCSV(csmName);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `personal-tasks-${csmName}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const count = personalTasksService.importTasks(content, false);
        alert(`Successfully imported ${count} tasks`);
        setShowImportExport(false);
      } catch (error) {
        alert('Failed to import tasks. Please check the file format.');
        console.error('Import error:', error);
      }
    };
    reader.readAsText(file);
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const activeTasks = tasks.filter(t => !t.isCompleted);
  const completedTasks = tasks.filter(t => t.isCompleted);

  return (
    <div className="personal-tasks-container">
      <div className="personal-tasks-header">
        <h3>📌 My Personal Tasks</h3>
        <div className="personal-tasks-actions">
          <span className="task-count-badge">
            {activeTasks.length} active
          </span>
          <button 
            className="import-export-btn"
            onClick={() => setShowImportExport(!showImportExport)}
            title="Import/Export tasks"
          >
            ⚙️
          </button>
          <button 
            className="add-personal-task-btn"
            onClick={() => setIsAddingTask(true)}
          >
            + Add Task
          </button>
        </div>
      </div>

      {showImportExport && (
        <div className="import-export-panel">
          <div className="import-export-row">
            <button onClick={handleExportJSON} className="export-btn">
              📥 Export JSON
            </button>
            <button onClick={handleExportCSV} className="export-btn">
              📊 Export CSV
            </button>
            <label className="import-btn">
              📤 Import JSON
              <input 
                ref={fileInputRef}
                type="file" 
                accept=".json" 
                onChange={handleImport}
                style={{ display: 'none' }}
              />
            </label>
          </div>
        </div>
      )}

      {isAddingTask && (
        <div className="add-task-form">
          <textarea
            value={newTaskContent}
            onChange={(e) => setNewTaskContent(e.target.value)}
            placeholder="What do you need to do?"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleAddTask();
              }
              if (e.key === 'Escape') {
                setIsAddingTask(false);
                setNewTaskContent('');
              }
            }}
          />
          <div className="form-actions">
            <button onClick={handleAddTask} className="save-btn">
              Save
            </button>
            <button 
              onClick={() => {
                setIsAddingTask(false);
                setNewTaskContent('');
              }}
              className="cancel-btn"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="personal-tasks-grid">
        {activeTasks.map(task => (
          <div key={task.id} className="personal-task-card">
            {editingTaskId === task.id ? (
              <div className="task-edit-mode">
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleUpdateTask(task.id);
                    }
                    if (e.key === 'Escape') {
                      setEditingTaskId(null);
                      setEditContent('');
                    }
                  }}
                />
                <div className="task-edit-actions">
                  <button 
                    onClick={() => handleUpdateTask(task.id)}
                    className="save-edit-btn"
                  >
                    ✓
                  </button>
                  <button 
                    onClick={() => {
                      setEditingTaskId(null);
                      setEditContent('');
                    }}
                    className="cancel-edit-btn"
                  >
                    ✗
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="task-content">
                  <input 
                    type="checkbox"
                    checked={task.isCompleted}
                    onChange={() => handleToggleComplete(task.id)}
                    className="task-checkbox"
                  />
                  <span className={task.isCompleted ? 'completed' : ''}>
                    {task.content}
                  </span>
                </div>
                <div className="task-footer">
                  <span className="task-date">
                    {new Date(task.createdAt).toLocaleDateString()}
                  </span>
                  <div className="task-actions">
                    <button 
                      onClick={() => {
                        setEditingTaskId(task.id);
                        setEditContent(task.content);
                      }}
                      className="edit-task-btn"
                      title="Edit"
                    >
                      ✏️
                    </button>
                    <button 
                      onClick={() => handleDeleteTask(task.id)}
                      className="delete-task-btn"
                      title="Delete"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {completedTasks.length > 0 && (
        <details className="completed-tasks-section">
          <summary className="completed-tasks-header">
            ✅ Completed ({completedTasks.length})
          </summary>
          <div className="personal-tasks-grid completed">
            {completedTasks.map(task => (
              <div key={task.id} className="personal-task-card completed">
                <div className="task-content">
                  <input 
                    type="checkbox"
                    checked={task.isCompleted}
                    onChange={() => handleToggleComplete(task.id)}
                    className="task-checkbox"
                  />
                  <span className="completed">
                    {task.content}
                  </span>
                </div>
                <div className="task-footer">
                  <span className="task-date">
                    Completed {new Date(task.completedAt!).toLocaleDateString()}
                  </span>
                  <button 
                    onClick={() => handleDeleteTask(task.id)}
                    className="delete-task-btn"
                    title="Delete"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      {tasks.length === 0 && !isAddingTask && (
        <div className="no-personal-tasks">
          <p>No personal tasks yet</p>
          <p className="hint">Click "Add Task" to create your first task</p>
        </div>
      )}
    </div>
  );
};