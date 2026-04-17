/**
 * Service for managing personal tasks for CSMs
 * Tasks are stored in localStorage and are not synced with HubSpot
 */

interface PersonalTask {
  id: string;
  content: string;
  createdAt: string;
  completedAt?: string;
  isCompleted: boolean;
  csmName: string; // Track which CSM created the task
}

class PersonalTasksService {
  private readonly STORAGE_KEY = 'csm-personal-tasks';
  
  /**
   * Get all personal tasks for a specific CSM
   */
  getTasks(csmName: string): PersonalTask[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) return [];
      
      const allTasks = JSON.parse(stored) as PersonalTask[];
      // Filter tasks for the specific CSM
      return allTasks.filter(task => task.csmName === csmName);
    } catch (error) {
      console.error('Error reading personal tasks:', error);
      return [];
    }
  }
  
  /**
   * Get all personal tasks (for export)
   */
  getAllTasks(): PersonalTask[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) return [];
      return JSON.parse(stored) as PersonalTask[];
    } catch (error) {
      console.error('Error reading all personal tasks:', error);
      return [];
    }
  }
  
  /**
   * Add a new personal task
   */
  addTask(content: string, csmName: string): PersonalTask {
    const newTask: PersonalTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      content,
      createdAt: new Date().toISOString(),
      isCompleted: false,
      csmName
    };
    
    try {
      const allTasks = this.getAllTasks();
      allTasks.push(newTask);
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(allTasks));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('personal-tasks-updated', {
        detail: { csmName }
      }));
      
      return newTask;
    } catch (error) {
      console.error('Error adding personal task:', error);
      throw error;
    }
  }
  
  /**
   * Update a personal task
   */
  updateTask(taskId: string, updates: Partial<PersonalTask>): void {
    try {
      const allTasks = this.getAllTasks();
      const taskIndex = allTasks.findIndex(t => t.id === taskId);
      
      if (taskIndex === -1) {
        throw new Error('Task not found');
      }
      
      allTasks[taskIndex] = { ...allTasks[taskIndex], ...updates };
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(allTasks));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('personal-tasks-updated', {
        detail: { csmName: allTasks[taskIndex].csmName }
      }));
    } catch (error) {
      console.error('Error updating personal task:', error);
      throw error;
    }
  }
  
  /**
   * Toggle task completion
   */
  toggleTaskComplete(taskId: string): void {
    try {
      const allTasks = this.getAllTasks();
      const task = allTasks.find(t => t.id === taskId);
      
      if (!task) {
        throw new Error('Task not found');
      }
      
      task.isCompleted = !task.isCompleted;
      task.completedAt = task.isCompleted ? new Date().toISOString() : undefined;
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(allTasks));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('personal-tasks-updated', {
        detail: { csmName: task.csmName }
      }));
    } catch (error) {
      console.error('Error toggling task completion:', error);
      throw error;
    }
  }
  
  /**
   * Delete a personal task
   */
  deleteTask(taskId: string): void {
    try {
      const allTasks = this.getAllTasks();
      const task = allTasks.find(t => t.id === taskId);
      
      if (!task) {
        throw new Error('Task not found');
      }
      
      const filteredTasks = allTasks.filter(t => t.id !== taskId);
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filteredTasks));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('personal-tasks-updated', {
        detail: { csmName: task.csmName }
      }));
    } catch (error) {
      console.error('Error deleting personal task:', error);
      throw error;
    }
  }
  
  /**
   * Export tasks as JSON string
   */
  exportTasks(csmName?: string): string {
    const tasks = csmName ? this.getTasks(csmName) : this.getAllTasks();
    return JSON.stringify(tasks, null, 2);
  }
  
  /**
   * Export tasks as CSV string
   */
  exportTasksAsCSV(csmName?: string): string {
    const tasks = csmName ? this.getTasks(csmName) : this.getAllTasks();
    
    if (tasks.length === 0) {
      return 'ID,Content,CSM,Created,Completed,Status\n';
    }
    
    // CSV header
    let csv = 'ID,Content,CSM,Created,Completed,Status\n';
    
    // Add each task as a row
    tasks.forEach(task => {
      const content = task.content.replace(/"/g, '""'); // Escape quotes
      const created = new Date(task.createdAt).toLocaleString();
      const completed = task.completedAt ? new Date(task.completedAt).toLocaleString() : '';
      const status = task.isCompleted ? 'Completed' : 'Active';
      
      csv += `"${task.id}","${content}","${task.csmName}","${created}","${completed}","${status}"\n`;
    });
    
    return csv;
  }
  
  /**
   * Import tasks from JSON string
   */
  importTasks(jsonString: string, overwrite: boolean = false): number {
    try {
      const importedTasks = JSON.parse(jsonString) as PersonalTask[];
      
      if (!Array.isArray(importedTasks)) {
        throw new Error('Invalid JSON format');
      }
      
      // Validate task structure
      importedTasks.forEach(task => {
        if (!task.id || !task.content || !task.csmName || !task.createdAt) {
          throw new Error('Invalid task structure');
        }
      });
      
      if (overwrite) {
        // Replace all tasks
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(importedTasks));
      } else {
        // Merge with existing tasks
        const existingTasks = this.getAllTasks();
        const existingIds = new Set(existingTasks.map(t => t.id));
        
        // Only add tasks that don't already exist
        const newTasks = importedTasks.filter(t => !existingIds.has(t.id));
        const mergedTasks = [...existingTasks, ...newTasks];
        
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(mergedTasks));
      }
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('personal-tasks-updated', {
        detail: { imported: true }
      }));
      
      return importedTasks.length;
    } catch (error) {
      console.error('Error importing tasks:', error);
      throw error;
    }
  }
  
  /**
   * Clear all tasks for a specific CSM
   */
  clearTasks(csmName: string): void {
    try {
      const allTasks = this.getAllTasks();
      const filteredTasks = allTasks.filter(t => t.csmName !== csmName);
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filteredTasks));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('personal-tasks-updated', {
        detail: { csmName }
      }));
    } catch (error) {
      console.error('Error clearing tasks:', error);
      throw error;
    }
  }
  
  /**
   * Get count of active tasks for a CSM
   */
  getActiveTaskCount(csmName: string): number {
    const tasks = this.getTasks(csmName);
    return tasks.filter(t => !t.isCompleted).length;
  }
}

export const personalTasksService = new PersonalTasksService();

// Add debug utilities in development
if (process.env.NODE_ENV === 'development') {
  (window as any).personalTasksDebug = {
    list: (csmName?: string) => {
      const tasks = csmName ? 
        personalTasksService.getTasks(csmName) : 
        personalTasksService.getAllTasks();
      console.table(tasks);
      return tasks;
    },
    
    export: (csmName?: string) => {
      const json = personalTasksService.exportTasks(csmName);
      console.log('📦 Personal tasks JSON:');
      console.log(json);
      return json;
    },
    
    exportCSV: (csmName?: string) => {
      const csv = personalTasksService.exportTasksAsCSV(csmName);
      console.log('📊 Personal tasks CSV:');
      console.log(csv);
      return csv;
    },
    
    clear: (csmName: string) => {
      if (window.confirm(`Clear all tasks for ${csmName}?`)) {
        personalTasksService.clearTasks(csmName);
        console.log('✅ Tasks cleared');
      }
    }
  };
  
  console.log('📝 Personal Tasks Debug Tools Available:');
  console.log('   personalTasksDebug.list(csmName?) - List tasks');
  console.log('   personalTasksDebug.export(csmName?) - Export as JSON');
  console.log('   personalTasksDebug.exportCSV(csmName?) - Export as CSV');
  console.log('   personalTasksDebug.clear(csmName) - Clear tasks for CSM');
}