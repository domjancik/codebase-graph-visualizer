// Tasks + Comments View Manager
class TasksCommentsView {
  constructor() {
    this.tasks = [];
    this.tasksWithComments = [];
    this.currentSort = 'newest';
    
    this.initializeEventListeners();
    this.loadTasksAndComments();
  }

  initializeEventListeners() {
    // Sort dropdown
    const sortSelect = document.getElementById('sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        this.currentSort = e.target.value;
        this.renderTasks();
      });
    }

    // Keyboard accessibility for sort select
    if (sortSelect) {
      sortSelect.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          sortSelect.focus();
          sortSelect.click();
        }
      });
    }
  }

  async loadTasksAndComments() {
    try {
      this.showLoading(true);
      
      // Fetch tasks from the graph API
      const response = await fetch('/api/graph');
      const data = await response.json();
      this.tasks = data.nodes.filter(node => node.type === 'task');
      
      // Fetch comments for each task
      const tasksWithComments = await Promise.all(
        this.tasks.map(async (task) => {
          try {
            const commentsResponse = await fetch(`/api/nodes/${task.id}/comments`);
            const comments = commentsResponse.ok ? await commentsResponse.json() : [];
            return {
              ...task,
              comments: comments || []
            };
          } catch (error) {
            console.warn(`Failed to load comments for task ${task.id}:`, error);
            return {
              ...task,
              comments: []
            };
          }
        })
      );

      this.tasksWithComments = tasksWithComments;
      this.renderTasks();
      
    } catch (error) {
      console.error('Error loading tasks and comments:', error);
      this.showError('Failed to load tasks and comments. Please try again.');
    } finally {
      this.showLoading(false);
    }
  }

  sortTasks(tasks) {
    const sorted = [...tasks];
    
    switch (this.currentSort) {
      case 'newest':
        return sorted.sort((a, b) => {
          const aTime = new Date(a.updatedAt || a.lastModified || a.createdAt || a.created || 0);
          const bTime = new Date(b.updatedAt || b.lastModified || b.createdAt || b.created || 0);
          return bTime - aTime;
        });
        
      case 'oldest':
        return sorted.sort((a, b) => {
          const aTime = new Date(a.updatedAt || a.lastModified || a.createdAt || a.created || 0);
          const bTime = new Date(b.updatedAt || b.lastModified || b.createdAt || b.created || 0);
          return aTime - bTime;
        });
        
      case 'progress-desc':
        return sorted.sort((a, b) => {
          const aProgress = this.normalizeProgress(a.progress || 0);
          const bProgress = this.normalizeProgress(b.progress || 0);
          return bProgress - aProgress;
        });
        
      case 'progress-asc':
        return sorted.sort((a, b) => {
          const aProgress = this.normalizeProgress(a.progress || 0);
          const bProgress = this.normalizeProgress(b.progress || 0);
          return aProgress - bProgress;
        });
        
      case 'status':
        const statusOrder = { 'IN_PROGRESS': 0, 'BLOCKED': 1, 'TODO': 2, 'DONE': 3, 'CANCELLED': 4 };
        return sorted.sort((a, b) => {
          const aOrder = statusOrder[a.status] ?? 999;
          const bOrder = statusOrder[b.status] ?? 999;
          if (aOrder !== bOrder) return aOrder - bOrder;
          return (a.name || '').localeCompare(b.name || '');
        });
        
      case 'name':
        return sorted.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        
      default:
        return sorted;
    }
  }

  normalizeProgress(progress) {
    let normalizedProgress = progress || 0;
    // If progress is greater than 1, assume it's a percentage and convert to decimal
    if (normalizedProgress > 1) {
      normalizedProgress = normalizedProgress / 100;
    }
    // Cap at 1.0 (100%)
    return Math.min(normalizedProgress, 1.0);
  }

  renderTasks() {
    const tasksList = document.getElementById('tasks-list');
    const emptyState = document.getElementById('empty-state');
    
    if (!tasksList) return;

    // Clear existing content
    tasksList.innerHTML = '';

    if (this.tasksWithComments.length === 0) {
      emptyState.style.display = 'block';
      tasksList.style.display = 'none';
      return;
    }

    emptyState.style.display = 'none';
    tasksList.style.display = 'flex';

    // Sort tasks
    const sortedTasks = this.sortTasks(this.tasksWithComments);

    // Render each task with its comments
    sortedTasks.forEach(task => {
      const taskElement = this.createTaskElement(task);
      tasksList.appendChild(taskElement);
    });
  }

  createTaskElement(task) {
    const taskDiv = document.createElement('div');
    taskDiv.className = 'task-item';
    taskDiv.setAttribute('data-task-id', task.id);
    taskDiv.setAttribute('tabindex', '0');

    // Normalize progress
    const normalizedProgress = this.normalizeProgress(task.progress || 0);
    const progressPercentage = Math.round(normalizedProgress * 100);

    // Get status display name and class
    const statusDisplayNames = {
      'TODO': 'Todo',
      'IN_PROGRESS': 'In Progress',
      'DONE': 'Done',
      'BLOCKED': 'Blocked',
      'CANCELLED': 'Cancelled'
    };
    const statusName = statusDisplayNames[task.status] || task.status;
    const statusClass = `status-${(task.status || 'todo').toLowerCase()}`;

    // Format last updated time
    const lastUpdated = this.formatTimestamp(
      task.updatedAt || task.lastModified || task.createdAt || task.created
    );

    // Create task HTML
    taskDiv.innerHTML = `
      <div class="task-header">
        <h2 class="task-title">${this.escapeHtml(task.name || 'Unnamed Task')}</h2>
        <div class="task-meta">
          <span class="task-status ${statusClass}">${statusName}</span>
          <span class="task-progress">${progressPercentage}%</span>
        </div>
      </div>
      
      <div class="comments-section">
        <div class="comments-header">
          💬 Comments (${task.comments.length})
        </div>
        ${this.renderComments(task.comments)}
      </div>
    `;

    return taskDiv;
  }

  renderComments(comments) {
    if (!comments || comments.length === 0) {
      return '<div class="no-comments">No comments yet.</div>';
    }

    // Sort comments by timestamp (oldest first for chronological reading)
    const sortedComments = [...comments].sort((a, b) => {
      const aTime = new Date(a.timestamp || a.created || 0);
      const bTime = new Date(b.timestamp || b.created || 0);
      return aTime - bTime;
    });

    const commentsHtml = sortedComments.map(comment => `
      <div class="comment-item">
        <div class="comment-meta">
          <span class="comment-author">${this.escapeHtml(comment.author || 'Unknown')}</span>
          <span class="comment-timestamp">${this.formatTimestamp(comment.timestamp || comment.created)}</span>
        </div>
        <div class="comment-content">
          ${this.renderMarkdown(comment.content || '')}
        </div>
      </div>
    `).join('');

    return `<div class="comments-list">${commentsHtml}</div>`;
  }

  renderMarkdown(text) {
    if (!text || typeof text !== 'string') {
      return this.escapeHtml(text || '');
    }
    
    try {
      // Configure marked with safe defaults and syntax highlighting
      if (typeof marked !== 'undefined') {
        // Configure marked options
        marked.setOptions({
          breaks: true, // Support line breaks
          gfm: true,    // GitHub Flavored Markdown
          sanitize: false, // We'll sanitize manually if needed
          highlight: function(code, lang) {
            if (typeof Prism !== 'undefined' && lang && Prism.languages[lang]) {
              try {
                return Prism.highlight(code, Prism.languages[lang], lang);
              } catch (e) {
                console.warn('Prism highlighting failed:', e);
              }
            }
            return code;
          }
        });
        
        return marked.parse(text);
      } else {
        // Fallback if marked is not available - just return plain text with basic formatting
        return text.replace(/\n/g, '<br>');
      }
    } catch (error) {
      console.warn('Markdown rendering failed:', error);
      return text.replace(/\n/g, '<br>');
    }
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  formatTimestamp(timestamp) {
    if (!timestamp) {
      return 'unknown';
    }
    
    try {
      const date = new Date(timestamp);
      const now = new Date();
      const diffInSeconds = Math.floor((now - date) / 1000);
      
      if (diffInSeconds < 60) {
        return `${diffInSeconds}s ago`;
      } else if (diffInSeconds < 3600) {
        const minutes = Math.floor(diffInSeconds / 60);
        return `${minutes}m ago`;
      } else if (diffInSeconds < 86400) {
        const hours = Math.floor(diffInSeconds / 3600);
        return `${hours}h ago`;
      } else if (diffInSeconds < 604800) {
        const days = Math.floor(diffInSeconds / 86400);
        return `${days}d ago`;
      } else {
        // For older items, show the actual date
        return date.toLocaleDateString();
      }
    } catch (error) {
      console.warn('Error formatting timestamp:', timestamp, error);
      return 'unknown';
    }
  }

  showLoading(show) {
    const loadingState = document.getElementById('loading-state');
    const tasksList = document.getElementById('tasks-list');
    const emptyState = document.getElementById('empty-state');
    
    if (loadingState) {
      loadingState.style.display = show ? 'block' : 'none';
    }
    
    if (show) {
      if (tasksList) tasksList.style.display = 'none';
      if (emptyState) emptyState.style.display = 'none';
    }
  }

  showError(message) {
    console.error(message);
    
    // Create error display
    const container = document.querySelector('.container');
    let errorDiv = document.getElementById('error-message');
    
    if (!errorDiv) {
      errorDiv = document.createElement('div');
      errorDiv.id = 'error-message';
      errorDiv.style.cssText = `
        background: rgba(248, 215, 218, 0.9);
        color: #721c24;
        padding: 1rem;
        border-radius: 8px;
        margin-bottom: 1rem;
        border: 1px solid rgba(245, 198, 203, 0.8);
        text-align: center;
      `;
      container.insertBefore(errorDiv, container.firstChild);
    }
    
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
    
    // Hide error after 5 seconds
    setTimeout(() => {
      if (errorDiv) errorDiv.style.display = 'none';
    }, 5000);
  }
}

// Initialize the view when the page loads
document.addEventListener('DOMContentLoaded', () => {
  window.tasksCommentsView = new TasksCommentsView();
});
