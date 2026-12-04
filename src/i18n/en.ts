export const EN_STRINGS = {
  appName: 'YuzuCode',
  tagline: 'Your Code. Your Workspace.',
  startScreen: {
    subtitle: 'Browser-based C++ IDE with customizable workspace docking and local-first storage.',
    newProject: 'New Project',
    openProject: 'Open Project',
    importZip: 'Import ZIP',
    openFolder: 'Open Local Folder',
    recentProjects: 'Recent Projects',
    noRecentProjects: 'No recent projects yet. Create a C++ project or import a ZIP archive to begin.',
    storageNotice:
      'Projects, layouts, snippets, and test cases are stored locally in your browser IndexedDB. Clearing browser storage or site eviction will remove local data unless you export a backup.',
    settings: 'Settings',
    themeLabel: 'Theme',
  },
  menus: {
    file: 'File',
    edit: 'Edit',
    selection: 'Selection',
    view: 'View',
    run: 'Run',
    tools: 'Tools',
    window: 'Window',
    help: 'Help',
  },
  actions: {
    run: 'Run',
    stop: 'Stop',
    build: 'Build',
    restart: 'Restart',
    save: 'Save',
    exportZip: 'Export ZIP',
    commandPalette: 'Command Palette',
    backToStart: 'Close Project',
  },
  compiler: {
    unavailableTitle: 'Isolated Compiler Service Unavailable',
    unavailableHint:
      'YuzuCode never runs arbitrary C++ inside the web server process. Configure COMPILER_API_URL to connect an isolated Piston-compatible sandbox.',
  },
  debugger: {
    unavailableTitle: 'Interactive Debugger Backend Not Connected',
    unavailableHint:
      'Step debugging (GDB / LLDB) requires a stateful debug-adapter sandbox. You can manage breakpoints, watch expressions, and inspect debug views; live stepping is disabled until a compatible GDB/LLDB debug backend is attached.',
  },
  terminal: {
    scopedNotice:
      'Scoped Virtual Project Terminal — operates safely on your local IndexedDB workspace files. Type "help" for available commands.',
  },
} as const;
