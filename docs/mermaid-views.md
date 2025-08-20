# Mermaid View Modes

The Codebase Graph Visualizer supports multiple view modes for architecture diagrams, including Mermaid-based rendering with different diagram types.

## View Mode Selection

In the architectural view (`/architectural-view.html`), users can switch between different visualization modes using the "View:" dropdown in the header controls:

- **D3**: Interactive SVG-based visualization with drag-and-drop positioning
- **Mermaid**: Static Mermaid flowchart with inferred icons
- **Architecture**: Mermaid architecture diagram using dedicated architecture syntax

## Mermaid Flowchart View

### Features
- **Inferred Icons**: Components automatically receive emoji icons based on their type:
  - 🏛️ SYSTEM
  - 🛠️ SERVICE  
  - 🗄️ DATABASE
  - 🔌 API
  - 📦 MODULE
  - 📚 LIBRARY
  - 📁 Default/Other

- **Relationship Labels**: Edges show relationship types between components
- **Codebase Filtering**: Respects the selected codebase filter
- **Dark Theme**: Configured for dark theme rendering

### Generated Syntax
```mermaid
flowchart TD
    component_id["🛠️ Component Name"]
    service_id["🗄️ Database Service"]
    component_id -->|DEPENDS_ON| service_id
```

## Mermaid Architecture View

### Features
- **Proper Architecture Syntax**: Uses Mermaid's dedicated `architecture-beta` syntax
- **Service Groups**: Components are grouped by codebase
- **Icon Integration**: Leverages Mermaid's built-in icon system
- **Hierarchical Layout**: Better represents system architecture

### Generated Syntax
```mermaid
architecture-beta
    group codebase_name(cloud)[Codebase Name]
    service component_id(database)[Component Name] in codebase_name
    service other_id(server)[Other Component] in codebase_name
    component_id:R --> L:other_id
```

## Interactive Features

### Zoom and Pan
- **Mouse Wheel**: Zoom in/out on the diagram
- **Click and Drag**: Pan around the diagram
- **Touch Support**: Mobile-friendly zoom and pan gestures

### Export Options
- **SVG Export**: Download the rendered diagram as SVG
- **Source Export**: Copy the generated Mermaid source code

## Technical Implementation

### Initialization
```javascript
// Mermaid is initialized with dark theme and security settings
window.mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    securityLevel: 'loose',
    fontFamily: 'Inter, Arial, sans-serif'
});
```

### View Switching
The `switchViewMode()` method handles toggling between visualization modes:
- Hides/shows appropriate containers
- Re-renders content based on current data
- Maintains filter states across view changes

### Data Processing
- Filters nodes/edges based on selected codebase
- Sanitizes IDs for Mermaid compatibility
- Escapes labels to prevent syntax issues
- Maps component types to appropriate icons

## Browser Compatibility

- Modern browsers supporting ES6+ modules
- Mermaid.js v10+ for architecture diagram support
- SVG rendering capabilities required

## Configuration

Mermaid settings can be customized in the `initializeMermaid()` method:
- Theme selection (dark, light, neutral)
- Security level for rendering
- Font family and sizing
- Icon registration (future enhancement)
