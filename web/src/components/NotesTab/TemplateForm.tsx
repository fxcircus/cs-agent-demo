import React, { useState, useEffect } from 'react';
import { NoteTemplate, NoteTemplateField } from './NoteTemplates';
import './TemplateForm.css';

interface TemplateFormProps {
  template: NoteTemplate;
  onSubmit: (data: any) => void;
  onCancel: () => void;
  breachedMetrics?: string; // Auto-populate for EBR template
  userName?: string; // User name from Frontegg
  userEmail?: string; // User email from Frontegg
}

export const TemplateForm: React.FC<TemplateFormProps> = ({ 
  template, 
  onSubmit, 
  onCancel,
  breachedMetrics,
  userName,
  userEmail
}) => {
  const [formData, setFormData] = useState<any>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    // Initialize form with auto-values
    const initialData: any = {};
    template.fields.forEach(field => {
      if (field.autoValue) {
        initialData[field.id] = typeof field.autoValue === 'function' 
          ? field.autoValue() 
          : field.autoValue;
      } else if (field.type === 'checkbox') {
        initialData[field.id] = false;
      } else if (field.type === 'checklist') {
        initialData[field.id] = [];
      } else {
        initialData[field.id] = '';
      }
      
      // Special case for EBR template - auto-populate metrics
      if (template.id === 'ebr' && field.id === 'usageMetrics' && breachedMetrics) {
        initialData[field.id] = breachedMetrics;
      }
    });
    setFormData(initialData);
  }, [template, breachedMetrics]);

  const handleFieldChange = (fieldId: string, value: any) => {
    setFormData((prev: any) => ({
      ...prev,
      [fieldId]: value
    }));
    
    // Clear error when field is modified
    if (errors[fieldId]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[fieldId];
        return newErrors;
      });
    }
  };

  const handleChecklistChange = (fieldId: string, option: string, checked: boolean) => {
    const currentList = formData[fieldId] || [];
    let newList;
    if (checked) {
      newList = [...currentList, option];
    } else {
      newList = currentList.filter((item: string) => item !== option);
    }
    handleFieldChange(fieldId, newList);
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    
    template.fields.forEach(field => {
      if (field.required) {
        const value = formData[field.id];
        if (!value || (Array.isArray(value) && value.length === 0) || 
            (typeof value === 'string' && !value.trim())) {
          newErrors[field.id] = `${field.label} is required`;
        }
      }
    });
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      onSubmit(formData);
    }
  };

  const renderField = (field: NoteTemplateField) => {
    const value = formData[field.id] || '';
    const error = errors[field.id];

    switch (field.type) {
      case 'text':
      case 'user':
        return (
          <div key={field.id} className="template-field">
            <label className="field-label">
              <strong>{field.label}</strong>
              {field.required && <span className="required">*</span>}
            </label>
            <input
              type="text"
              value={value}
              onChange={(e) => handleFieldChange(field.id, e.target.value)}
              placeholder={field.placeholder}
              className={`field-input ${error ? 'error' : ''}`}
              readOnly={!!(field.autoValue && field.type === 'user')}
            />
            {error && <span className="field-error">{error}</span>}
          </div>
        );

      case 'date':
        return (
          <div key={field.id} className="template-field">
            <label className="field-label">
              <strong>{field.label}</strong>
              {field.required && <span className="required">*</span>}
            </label>
            <input
              type="date"
              value={value}
              onChange={(e) => handleFieldChange(field.id, e.target.value)}
              className={`field-input ${error ? 'error' : ''}`}
            />
            {error && <span className="field-error">{error}</span>}
          </div>
        );

      case 'select':
        return (
          <div key={field.id} className="template-field">
            <label className="field-label">
              <strong>{field.label}</strong>
              {field.required && <span className="required">*</span>}
            </label>
            <select
              value={value}
              onChange={(e) => handleFieldChange(field.id, e.target.value)}
              className={`field-select ${error ? 'error' : ''} priority-${value.toLowerCase()}`}
            >
              <option value="">Select {field.label}</option>
              {field.options?.map(option => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            {error && <span className="field-error">{error}</span>}
          </div>
        );

      case 'textarea':
        return (
          <div key={field.id} className="template-field">
            <label className="field-label">
              <strong>{field.label}</strong>
              {field.required && <span className="required">*</span>}
            </label>
            <textarea
              value={value}
              onChange={(e) => handleFieldChange(field.id, e.target.value)}
              placeholder={field.placeholder}
              className={`field-textarea ${error ? 'error' : ''}`}
              rows={5}
            />
            {error && <span className="field-error">{error}</span>}
          </div>
        );

      case 'checkbox':
        return (
          <div key={field.id} className="template-field checkbox-field">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={value}
                onChange={(e) => handleFieldChange(field.id, e.target.checked)}
              />
              <strong>{field.label}</strong>
              {field.required && <span className="required">*</span>}
            </label>
            {error && <span className="field-error">{error}</span>}
          </div>
        );

      case 'rating':
        return (
          <div key={field.id} className="template-field">
            <label className="field-label">
              <strong>{field.label}</strong>
              {field.required && <span className="required">*</span>}
            </label>
            <div className="rating-field">
              {field.options?.map(rating => (
                <label key={rating} className="rating-option">
                  <input
                    type="radio"
                    name={field.id}
                    value={rating}
                    checked={value === rating}
                    onChange={(e) => handleFieldChange(field.id, e.target.value)}
                  />
                  <span className={`rating-star ${value >= rating ? 'active' : ''}`}>
                    {rating} ⭐
                  </span>
                </label>
              ))}
            </div>
            {error && <span className="field-error">{error}</span>}
          </div>
        );

      case 'checklist':
        return (
          <div key={field.id} className="template-field">
            <label className="field-label">
              <strong>{field.label}</strong>
              {field.required && <span className="required">*</span>}
            </label>
            <div className="checklist-field">
              {field.options?.map(option => (
                <label key={option} className="checklist-option">
                  <input
                    type="checkbox"
                    checked={value.includes(option)}
                    onChange={(e) => handleChecklistChange(field.id, option, e.target.checked)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
            {error && <span className="field-error">{error}</span>}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <form onSubmit={handleSubmit} className="template-form">
      <div className="template-header">
        <h2>{template.icon} {template.name}</h2>
      </div>
      
      <div className="template-fields">
        {template.fields.map(field => renderField(field))}
      </div>
      
      <div className="template-actions">
        <button type="submit" className="submit-btn">
          Create Note
        </button>
        <button type="button" onClick={onCancel} className="cancel-btn">
          Cancel
        </button>
      </div>
    </form>
  );
};