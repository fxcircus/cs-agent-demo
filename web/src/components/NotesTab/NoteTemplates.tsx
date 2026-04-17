export interface NoteTemplateField {
  id: string;
  label: string;
  type: 'text' | 'textarea' | 'date' | 'select' | 'checkbox' | 'rating' | 'checklist' | 'user';
  required?: boolean;
  options?: string[];
  placeholder?: string;
  autoValue?: string | (() => string);
  richText?: boolean;
}

export interface NoteTemplate {
  id: string;
  name: string;
  icon: string;
  fields: NoteTemplateField[];
  formatNote: (data: any, createdBy?: string) => string;
}

// Helper function to get current date in a readable format
const getCurrentDate = () => {
  return new Date().toLocaleDateString('en-US', { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });
};

export const noteTemplates: NoteTemplate[] = [
  {
    id: 'task',
    name: 'Task',
    icon: '📋',
    fields: [
      {
        id: 'taskCreated',
        label: 'Task Created',
        type: 'text',
        autoValue: getCurrentDate,
        required: true
      },
      {
        id: 'priority',
        label: 'Priority Level',
        type: 'select',
        options: ['Low', 'Medium', 'High', 'Urgent'],
        required: true
      },
      {
        id: 'description',
        label: 'Description',
        type: 'textarea',
        placeholder: 'Describe the task details...',
        richText: true,
        required: true
      },
      {
        id: 'dueDate',
        label: 'Due Date',
        type: 'date',
        required: false
      },
      {
        id: 'completed',
        label: 'Completion Status',
        type: 'checkbox',
        required: false
      },
      {
        id: 'attachments',
        label: 'Attachments/Links',
        type: 'textarea',
        placeholder: 'Add URLs or file references...',
        required: false
      }
    ],
    formatNote: (data, createdBy) => {
      const priorityColors = {
        'Low': '#10b981',
        'Medium': '#f59e0b',
        'High': '#ef4444',
        'Urgent': '#dc2626'
      };
      
      const priorityColor = priorityColors[data.priority as keyof typeof priorityColors] || '#666';
      
      let html = `<h1>📋 Task</h1>`;
      html += `<p><strong>Created:</strong> ${data.taskCreated}</p>`;
      html += `<p><strong>Created By:</strong> ${createdBy || 'User'}</p>`;
      html += `<p><strong>Priority:</strong> <span style="color: ${priorityColor}; font-weight: bold;">${data.priority}</span></p>`;
      
      if (data.dueDate) {
        html += `<p><strong>Due Date:</strong> ${new Date(data.dueDate).toLocaleDateString()}</p>`;
      }
      
      html += `<h2>Description</h2>`;
      html += `<p>${data.description.replace(/\n/g, '<br>')}</p>`;
      
      if (data.completed) {
        html += `<p><strong>Status:</strong> ✅ Completed</p>`;
      } else {
        html += `<p><strong>Status:</strong> ⏳ In Progress</p>`;
      }
      
      if (data.attachments) {
        html += `<h2>Attachments/Links</h2>`;
        html += `<p>${data.attachments.replace(/\n/g, '<br>')}</p>`;
      }
      
      return html;
    }
  },
  
  {
    id: 'ebr',
    name: 'Executive Business Review (EBR)',
    icon: '📊',
    fields: [
      {
        id: 'meetingDate',
        label: 'Meeting Date',
        type: 'text',
        autoValue: getCurrentDate,
        required: true
      },
      {
        id: 'usageMetrics',
        label: 'Current Usage Metrics',
        type: 'textarea',
        placeholder: 'Auto-populated from breached metrics...',
        richText: true,
        required: false
      },
      {
        id: 'challenges',
        label: 'Challenges & Pain Points',
        type: 'textarea',
        placeholder: '• Challenge 1\n• Challenge 2\n• Challenge 3',
        richText: true,
        required: true
      },
      {
        id: 'successes',
        label: 'Success Stories & Wins',
        type: 'textarea',
        placeholder: '• Success 1\n• Success 2\n• Success 3',
        richText: true,
        required: true
      },
      {
        id: 'roadmap',
        label: 'Roadmap & Feature Requests',
        type: 'textarea',
        placeholder: '• Feature 1 (High Priority)\n• Feature 2 (Medium Priority)',
        richText: true,
        required: false
      },
      {
        id: 'actionItems',
        label: 'Action Items',
        type: 'textarea',
        placeholder: '• Action 1 - Owner - Due Date\n• Action 2 - Owner - Due Date',
        richText: true,
        required: true
      },
      {
        id: 'nextEBR',
        label: 'Next EBR Scheduled',
        type: 'date',
        required: false
      }
    ],
    formatNote: (data, createdBy) => {
      let html = `<h1>📊 Executive Business Review</h1>`;
      html += `<p><strong>Meeting Date:</strong> ${data.meetingDate}</p>`;
      html += `<p><strong>Created By:</strong> ${createdBy || 'User'}</p>`;
      
      if (data.usageMetrics) {
        html += `<h2>Current Usage Metrics</h2>`;
        html += `<p>${data.usageMetrics.replace(/\n/g, '<br>')}</p>`;
      }
      
      html += `<h2>Challenges & Pain Points</h2>`;
      html += `<p>${data.challenges.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      
      html += `<h2>Success Stories & Wins</h2>`;
      html += `<p>${data.successes.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      
      if (data.roadmap) {
        html += `<h2>Roadmap & Feature Requests</h2>`;
        html += `<p>${data.roadmap.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      }
      
      html += `<h2>Action Items</h2>`;
      html += `<p>${data.actionItems.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      
      if (data.nextEBR) {
        html += `<p><strong>Next EBR Scheduled:</strong> ${new Date(data.nextEBR).toLocaleDateString()}</p>`;
      }
      
      return html;
    }
  },
  
  {
    id: 'general',
    name: 'General Note',
    icon: '📝',
    fields: [
      {
        id: 'noteDate',
        label: 'Note Date',
        type: 'text',
        autoValue: getCurrentDate,
        required: true
      },
      {
        id: 'content',
        label: 'Note Content',
        type: 'textarea',
        placeholder: 'Enter your note here...',
        richText: true,
        required: true
      },
      {
        id: 'attachments',
        label: 'Attachments/Links',
        type: 'textarea',
        placeholder: 'Add URLs or file references...',
        required: false
      }
    ],
    formatNote: (data, createdBy) => {
      let html = `<h1>📝 General Note</h1>`;
      html += `<p><strong>Date:</strong> ${data.noteDate}</p>`;
      html += `<p><strong>Created By:</strong> ${createdBy || 'User'}</p>`;
      html += `<h2>Content</h2>`;
      html += `<p>${data.content.replace(/\n/g, '<br>')}</p>`;
      
      if (data.attachments) {
        html += `<h2>Attachments/Links</h2>`;
        html += `<p>${data.attachments.replace(/\n/g, '<br>')}</p>`;
      }
      
      return html;
    }
  },
  
  {
    id: 'demo',
    name: 'Demo',
    icon: '🎯',
    fields: [
      {
        id: 'demoDate',
        label: 'Demo Date',
        type: 'text',
        autoValue: getCurrentDate,
        required: true
      },
      {
        id: 'useCase',
        label: 'Customer Use Case',
        type: 'textarea',
        placeholder: 'Describe the customer use case...',
        richText: true,
        required: true
      },
      {
        id: 'features',
        label: 'Features Demonstrated',
        type: 'checklist',
        options: [
          'Builder',
          'Admin Portal',
          'Applications',
          'Custom Login UI',
          'API integration',
          'Sub-organizations',
          'Entitlements (Plan catalog, Feature flags)',
          'Roles & Permissions',
          'Session management',
          'Security Suite',
          'Monitoring logs',
          'SSO'
        ],
        required: true
      },
      {
        id: 'technicalGaps',
        label: 'Technical Gaps/Follow-up',
        type: 'textarea',
        placeholder: '• Gap 1\n• Gap 2\n• Follow-up needed on...',
        richText: true,
        required: false
      },
      {
        id: 'engagementLevel',
        label: 'Engagement Level',
        type: 'rating',
        options: ['1', '2', '3', '4', '5'],
        required: true
      },
      {
        id: 'nextSteps',
        label: 'Next Steps & Timeline',
        type: 'textarea',
        placeholder: '• Step 1 - Owner - Date\n• Step 2 - Owner - Date',
        richText: true,
        required: true
      }
    ],
    formatNote: (data, createdBy) => {
      let html = `<h1>🎯 Demo</h1>`;
      html += `<p><strong>Demo Date:</strong> ${data.demoDate}</p>`;
      html += `<p><strong>Created By:</strong> ${createdBy || 'User'}</p>`;
      
      html += `<h2>Customer Use Case</h2>`;
      html += `<p>${data.useCase.replace(/\n/g, '<br>')}</p>`;
      
      html += `<h2>Features Demonstrated</h2>`;
      if (data.features && Array.isArray(data.features)) {
        html += '<ul>';
        data.features.forEach((feature: string) => {
          html += `<li>✓ ${feature}</li>`;
        });
        html += '</ul>';
      }
      
      if (data.technicalGaps) {
        html += `<h2>Technical Gaps/Follow-up</h2>`;
        html += `<p>${data.technicalGaps.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      }
      
      const stars = '⭐'.repeat(parseInt(data.engagementLevel || '0'));
      html += `<p><strong>Engagement Level:</strong> ${stars} (${data.engagementLevel}/5)</p>`;
      
      html += `<h2>Next Steps & Timeline</h2>`;
      html += `<p>${data.nextSteps.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      
      return html;
    }
  },
  
  {
    id: 'poc',
    name: 'Proof of Concept (POC)',
    icon: '🔬',
    fields: [
      {
        id: 'startDate',
        label: 'POC Start Date',
        type: 'text',
        autoValue: getCurrentDate,
        required: true
      },
      {
        id: 'successCriteria',
        label: 'Success Criteria',
        type: 'textarea',
        placeholder: '1. Criteria one\n2. Criteria two\n3. Criteria three',
        richText: true,
        required: true
      },
      {
        id: 'duration',
        label: 'Duration & Scope',
        type: 'textarea',
        placeholder: 'Timeline: X weeks\nDeliverables:\n• Deliverable 1\n• Deliverable 2',
        richText: true,
        required: true
      },
      {
        id: 'environment',
        label: 'Environment Setup',
        type: 'textarea',
        placeholder: 'Technical environment details...',
        richText: true,
        required: true
      },
      {
        id: 'participants',
        label: 'Key Participants',
        type: 'textarea',
        placeholder: '• Name - Role - Contact\n• Name - Role - Contact',
        richText: true,
        required: true
      }
    ],
    formatNote: (data, createdBy) => {
      let html = `<h1>🔬 Proof of Concept (POC)</h1>`;
      html += `<p><strong>POC Start Date:</strong> ${data.startDate}</p>`;
      html += `<p><strong>Created By:</strong> ${createdBy || 'User'}</p>`;
      
      html += `<h2>Success Criteria</h2>`;
      const criteria = data.successCriteria.replace(/\n/g, '<br>');
      html += `<p>${criteria}</p>`;
      
      html += `<h2>Duration & Scope</h2>`;
      html += `<p>${data.duration.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      
      html += `<h2>Environment Setup</h2>`;
      html += `<p>${data.environment.replace(/\n/g, '<br>')}</p>`;
      
      html += `<h2>Key Participants</h2>`;
      html += `<p>${data.participants.replace(/\n/g, '<br>').replace(/•/g, '•')}</p>`;
      
      return html;
    }
  }
];

// Helper function to get template by ID
export const getTemplateById = (id: string): NoteTemplate | undefined => {
  return noteTemplates.find(template => template.id === id);
};

// Helper function to format note with template
export const formatNoteWithTemplate = (templateId: string, data: any, createdBy?: string): string => {
  const template = getTemplateById(templateId);
  if (!template) {
    return data.content || '';
  }
  return template.formatNote(data, createdBy);
};