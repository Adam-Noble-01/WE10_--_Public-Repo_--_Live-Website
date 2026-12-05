// =============================================================================
// NOBLE ARCHITECTURE - NAVIGATION MODULE
// =============================================================================
//
// FILE       : UserInterface__Navigation__.js
// NAMESPACE  : NaProjectAdmin.Navigation
// MODULE     : Navigation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Manages dynamic navigation menu and sidebar
// CREATED    : 31-Jan-2026
//
// DESCRIPTION:
// - Builds navigation menu dynamically based on available project files
// - Manages sidebar toggle functionality
// - Handles navigation state and active items
// - Integrates Editor Tools when running on a localhost Flask server that
//   serves them (port 8081, or the Project Vision Studio on 8090)
// - Multi-contract system support with per-contract menu items
//
// -----
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 2.4.0
// - Multi-Invoice Sidebar Clarity
//   - Singular/plural label ('Invoice' vs 'Invoices') matching Quotation
//   - Sidebar badge includes unpaid/overdue count when multiple invoices exist
//     (e.g. '2 Due', '1 Due', '2 Overdue') so clients see multiple invoices
//     before even opening the Invoices view
//
// 10-Oct-2026 - Version 2.3.0
// - Editor Tools in the Studio
//   - detectLocalDevMode() also accepts any server whose /api/health lists the
//     'projectadmin-editor-tools' capability, so the Project Vision Studio on
//     port 8090 shows the Editor Tools, not only the port 8081 server
//   - A server that does not list it (a Studio process started before this)
//     keeps the client's view rather than offering editors that could not save
//
// 10-Oct-2026 - Version 2.2.0
// - Vector Menu Icons
//   - Emoji replaced with house-style SVG line icons in 07__AppAssets__NaProjectAdmin
//   - One icon per contract type via CONTRACT_ICONS; unknown ids fall back to Contract
//   - Icons render as <img>; the stylesheet turns them white on the active row
//
// 01-Feb-2026 - Version 2.1.0
// - Cover Letter System (v0.6.0)
//   - Added "Welcome" menu item as first item
//   - Added showCoverLetter action handler
//   - Cover letter displays as landing page when enabled
//
// 01-Feb-2026 - Version 2.0.0
// - Multi-Contract System
//   - Dynamic contract menu items based on enabled contracts
//   - Per-contract signature status badges
//   - Contract manager editor integration
//
// 31-Jan-2026 - Version 1.1.0
// - Editor Tools Integration
//   - Added detectLocalDevMode() for Flask server detection
//   - Added Editor Tools section in menu when on localhost
//   - Added inline editor loading into main content area
//
// 31-Jan-2026 - Version 1.0.0
// - Initial Stable Release
//   - Dynamic menu generation
//   - Sidebar toggle
//
// =============================================================================

// #region -----
// MODULE | Navigation
// -----

    (function() {
        'use strict';

        // STATE | Navigation Variables
        // ------------------------------------------------------------
        let currentActiveItem        = null;                         // <-- Currently active nav item
        let sidebarOpen              = true;                         // <-- Sidebar state (true = open)
        let projectData              = null;                         // <-- Loaded project data
        let isLocalDevMode           = null;                         // <-- Local Flask server mode
        const EDITOR_TOOLS_CAPABILITY = 'projectadmin-editor-tools'; // <-- Listed in /api/health by every server with the editor routes
        let activeEditorFrame        = null;                         // <-- Currently loaded editor iframe

        // CONSTANTS | Menu Icons
        // ------------------------------------------------------------
        const MENU_ICON_FOLDER       = '07__AppAssets__NaProjectAdmin/UiIcons__MenuIcons__NaAdminMenu/';
        const CONTRACT_ICONS         = {                             // <-- ContractRegistry id -> icon name
            'general-business'       : 'Contract',
            'concept-design'         : 'ConceptDesign',
            'planning-approval'      : 'PlanningApproval',
            'building-regulations'   : 'BuildingRegulations',
            'project-management'     : 'ProjectManagement',
            'building-surveying'     : 'BuildingSurveying',
            'planvision-app'         : 'PlanVisionApp',
            'truevision-app'         : 'TrueVisionApp',
            'project-vision'         : 'ProjectVisionApp'
        };

        // FUNCTION | Initialise Navigation
        // ------------------------------------------------------------
        function initialise() {
            console.log('[Navigation] Initialising...');

            setupSidebarToggle();
            setupNavClickHandlers();

            // Listen for project fully loaded event before showing tutorial
            window.addEventListener('projectFullyLoaded', () => {
                console.log('[Navigation] Project fully loaded - starting menu demonstration');
                demonstrateMenu();
            }, { once: true });

            console.log('[Navigation] Initialised');
        }
        // ---------------------------------------------------------------

        // FUNCTION | Setup Sidebar Toggle
        // ------------------------------------------------------------
        function setupSidebarToggle() {
            const toggleBtn = document.getElementById('toggle-sidebar-btn');
            
            if (toggleBtn) {
                toggleBtn.addEventListener('click', toggleSidebar);
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Toggle Sidebar
        // ------------------------------------------------------------
        function toggleSidebar() {
            const sidebar = document.getElementById('sidebar');
            const mainContent = document.getElementById('main-content');
            const tutorialOverlay = document.getElementById('menu-tutorial-overlay');

            if (!sidebar) return;

            // Hide tutorial overlay when user clicks menu button
            if (tutorialOverlay && tutorialOverlay.style.display === 'block') {
                tutorialOverlay.style.display = 'none';
            }

            sidebarOpen = !sidebarOpen;

            if (sidebarOpen) {
                sidebar.classList.add('open');
                if (mainContent) {
                    mainContent.classList.remove('expanded');
                }
            } else {
                sidebar.classList.remove('open');
                if (mainContent) {
                    mainContent.classList.add('expanded');
                }
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Collapse Sidebar
        // ------------------------------------------------------------
        function collapseSidebar() {
            const sidebar = document.getElementById('sidebar');
            const mainContent = document.getElementById('main-content');

            if (sidebar) {
                sidebar.classList.remove('open');
                sidebarOpen = false;
            }
            if (mainContent) {
                mainContent.classList.add('expanded');
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Expand Sidebar
        // ------------------------------------------------------------
        function expandSidebar() {
            const sidebar = document.getElementById('sidebar');
            const mainContent = document.getElementById('main-content');

            if (sidebar) {
                sidebar.classList.add('open');
                sidebarOpen = true;
            }
            if (mainContent) {
                mainContent.classList.remove('expanded');
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Detect Local Dev Mode
        // ------------------------------------------------------------
        async function detectLocalDevMode() {
            // Return cached result if available
            if (isLocalDevMode !== null) {
                return isLocalDevMode;
            }

            // Check hostname first (quick check)
            const hostname = window.location.hostname;
            if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
                isLocalDevMode = false;
                return false;
            }

            // Check if file:// protocol
            if (window.location.protocol === 'file:') {
                isLocalDevMode = false;
                return false;
            }

            // Verify Flask server is responding
            try {
                const response = await fetch('/api/health', {
                    method: 'GET',
                    headers: { 'Accept': 'application/json' }
                });

                if (response.ok) {
                    const data = await response.json();
                    isLocalDevMode = data.status === 'ok' && 
                                    (data.service === 'na-projectadmin-local-dev' ||       // <-- The port 8081 server, before it listed capabilities
                                     (Array.isArray(data.capabilities) &&
                                      data.capabilities.includes(EDITOR_TOOLS_CAPABILITY))); // <-- Any server with the editor routes: 8081, or the Studio on 8090
                    console.log('[Navigation] Local dev mode:', isLocalDevMode);
                    return isLocalDevMode;
                }
            } catch (error) {
                console.log('[Navigation] Flask server not available');
            }

            isLocalDevMode = false;
            return false;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Build Menu
        // ------------------------------------------------------------
        async function buildMenu(projectCode, config) {
            console.log('[Navigation] Building menu for project:', projectCode);

            const navMenu = document.getElementById('nav-menu');
            if (!navMenu) return;

            // Clear existing menu
            navMenu.innerHTML = '';

            // Store project data reference
            projectData = {
                projectCode          : projectCode,
                config               : config
            };

            // Build menu items based on available content
            const menuItems = await detectAvailableContent(projectCode, config);

            // Render menu items
            menuItems.forEach(item => {
                const li = createMenuItem(item);
                navMenu.appendChild(li);
            });

            // Set first item as active if none specified
            if (menuItems.length > 0 && !currentActiveItem) {
                setActiveItem(menuItems[0].id);
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Detect Available Content
        // ------------------------------------------------------------
        async function detectAvailableContent(projectCode, config) {
            const items = [];
            const appConfig = window.NaProjectAdmin.ConfigManager?.getConfig();

            // Add Welcome/Cover Letter item if enabled (v0.6.0)
            if (appConfig?.AppConfig?.Features?.CoverLetterSystem?.enabled === true) {
                items.push({
                    id                   : 'welcome',
                    label                : 'Welcome',
                    icon                 : 'Welcome',                // <-- House
                    action               : 'showCoverLetter'
                });
            }

            // Add Quotation / Quotations menu item (pluralised when multiple exist)
            if (appConfig?.AppConfig?.Features?.QuotationSystem?.enabled === true) {
                const quotationCount = await getQuotationCount();
                const hasMultiple    = quotationCount > 1;

                items.push({
                    id                   : 'quotation',
                    label                : hasMultiple ? 'Quotations' : 'Quotation',
                    icon                 : 'Quotation',              // <-- Sheet with a pound sign
                    action               : hasMultiple ? 'showQuotationPicker' : 'showQuotation',
                    badge                : await checkQuotationSigned() ? 'Signed' : null,
                    badgeClass           : 'nav-menu__badge'
                });
            }

            // Add Invoice menu item if enabled and invoices exist for this project
            const invoiceNavStatus = appConfig?.AppConfig?.Features?.InvoiceSystem?.enabled === true
                ? await getInvoiceNavStatus()
                : null;

            if (invoiceNavStatus !== null) {
                items.push({
                    id                   : 'invoices',
                    label                : invoiceNavStatus.label      || 'Invoices',
                    icon                 : 'Invoices',               // <-- Receipt
                    action               : 'showInvoice',
                    badge                : invoiceNavStatus.badge      || null,
                    badgeClass           : invoiceNavStatus.badgeClass || null
                });
            }

            // Add contracts section
            if (appConfig?.AppConfig?.Features?.TermsSystem?.enabled === true) {
                // Add contracts label
                items.push({
                    id                   : 'contracts-label',
                    type                 : 'label',
                    label                : 'Contracts'
                });

                // Get enabled contracts for this project
                const contractLoader = window.NaProjectAdmin.ContractLoader;
                let enabledContracts = [];

                if (contractLoader) {
                    enabledContracts = contractLoader.getEnabledContracts(config);
                } else {
                    // Fallback: show legacy terms item
                    enabledContracts = ['legacy'];
                }

                // Add menu item for each enabled contract
                for (const contractId of enabledContracts) {
                    if (contractId === 'legacy') {
                        // Legacy single terms item
                        items.push({
                            id               : 'terms',
                            label            : 'Terms & Conditions',
                            icon             : 'Contract',           // <-- Signed sheet
                            action           : 'showTerms',
                            badge            : await checkTermsSigned() ? 'Signed' : null,
                            badgeClass       : 'nav-menu__badge'
                        });
                    } else {
                        // Multi-contract item
                        const contractDef = contractLoader.getContractDefinition(contractId);
                        const isSigned = await checkContractSigned(contractId);

                        items.push({
                            id               : `contract_${contractId}`,
                            label            : contractDef?.shortName || contractDef?.name || contractId,
                            icon             : CONTRACT_ICONS[contractId] || 'Contract', // <-- Per contract type
                            action           : 'showContract',
                            actionData       : contractId,
                            badge            : isSigned ? 'Signed' : 'Pending',
                            badgeClass       : isSigned ? 'nav-menu__badge' : 'nav-menu__badge nav-menu__badge--warning'
                        });
                    }
                }
            }

            // Add signature status item
            if (appConfig?.AppConfig?.Features?.SignatureSystem?.enabled === true) {
                items.push({
                    id                   : 'separator-sig',
                    type                 : 'separator'
                });

                const signatureStatus = await getSignatureStatus(config);
                items.push({
                    id                   : 'signatures',
                    label                : 'Signature Status',
                    icon                 : 'SignatureStatus',        // <-- Pen and signature
                    action               : 'showSignatureStatus',
                    badge                : signatureStatus.badge,
                    badgeClass           : signatureStatus.badgeClass
                });
            }

            // Add separator
            items.push({
                id                       : 'separator-1',
                type                     : 'separator'
            });

            // Add download PDF option
            items.push({
                id                       : 'download-pdf',
                label                    : 'Download PDF',
                icon                     : 'DownloadPdf',            // <-- Arrow into a tray
                action                   : 'downloadPdf'
            });

            // Add print/download option
            items.push({
                id                       : 'print',
                label                    : 'Print Documents',
                icon                     : 'PrintDocuments',         // <-- Printer
                action                   : 'printDocuments'
            });

            // Add logout option
            items.push({
                id                       : 'logout',
                label                    : 'Logout',
                icon                     : 'Logout',                 // <-- Door frame and exit arrow
                action                   : 'logout'
            });

            // Check for local dev mode and add editor tools
            const isDevMode = await detectLocalDevMode();
            if (isDevMode) {
                // Add separator before editor tools
                items.push({
                    id                   : 'separator-editor',
                    type                 : 'separator'
                });

                // Add section label
                items.push({
                    id                   : 'editor-label',
                    type                 : 'label',
                    label                : 'Editor Tools'
                });

                // Edit Project Config
                items.push({
                    id                   : 'edit-config',
                    label                : 'Edit Project Config',
                    icon                 : 'EditProjectConfig',      // <-- Gear
                    action               : 'editProjectConfig',
                    badge                : 'Dev',
                    badgeClass           : 'nav-menu__badge nav-menu__badge--dev'
                });

                // Quotation Manager
                items.push({
                    id                   : 'edit-quotation',
                    label                : 'Quotation Manager',
                    icon                 : 'QuotationManager',       // <-- Quotation sheet and pencil
                    action               : 'editQuotation',
                    badge                : 'Dev',
                    badgeClass           : 'nav-menu__badge nav-menu__badge--dev'
                });

                // Invoice Manager
                items.push({
                    id                   : 'edit-invoices',
                    label                : 'Invoice Manager',
                    icon                 : 'InvoiceManager',         // <-- Receipt and pencil
                    action               : 'editInvoices',
                    badge                : 'Dev',
                    badgeClass           : 'nav-menu__badge nav-menu__badge--dev'
                });

                // Contract Manager
                items.push({
                    id                   : 'edit-contracts',
                    label                : 'Contract Manager',
                    icon                 : 'ContractManager',        // <-- Contract sheet and pencil
                    action               : 'editContracts',
                    badge                : 'Dev',
                    badgeClass           : 'nav-menu__badge nav-menu__badge--dev'
                });

                // Project Manager
                items.push({
                    id                   : 'project-manager',
                    label                : 'Project Manager',
                    icon                 : 'ProjectManager',         // <-- Folder
                    action               : 'openProjectManager',
                    badge                : 'Dev',
                    badgeClass           : 'nav-menu__badge nav-menu__badge--dev'
                });
            }

            return items;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Get Invoice Nav Status
        // ------------------------------------------------------------
        async function getInvoiceNavStatus() {
            const invoicesData = await window.NaProjectAdmin.UserInterfaceMain?.loadInvoiceData();

            if (!invoicesData?.invoices?.length) return null;

            const totalCount      = invoicesData.invoices.length;
            const hasMultiple     = totalCount > 1;
            const label           = hasMultiple ? 'Invoices' : 'Invoice';
            const InvoiceRenderer = window.NaProjectAdmin.InvoiceRenderer;

            let overdueCount = 0;
            let dueCount     = 0;

            for (const invoice of invoicesData.invoices) {
                if (invoice.status === 'paid') continue;

                const daysOverdue = InvoiceRenderer?.calculateDaysOverdue(invoice.dueDate) ?? 0;
                if (daysOverdue > 0) {
                    overdueCount++;
                } else {
                    dueCount++;
                }
            }

            if (overdueCount > 0) {
                const badge = hasMultiple ? `${overdueCount} Overdue` : 'Overdue';
                return { label: label, badge: badge, badgeClass: 'nav-menu__badge nav-menu__badge--error' };
            }

            if (dueCount > 0) {
                const badge = hasMultiple ? `${dueCount} Due` : 'Due';
                return { label: label, badge: badge, badgeClass: 'nav-menu__badge nav-menu__badge--warning' };
            }

            return { label: label, badge: 'Paid', badgeClass: 'nav-menu__badge nav-menu__badge--paid' };
        }
        // ---------------------------------------------------------------

        // FUNCTION | Get Quotation Count (for menu pluralisation)
        // ------------------------------------------------------------
        async function getQuotationCount() {
            try {
                const uiMain = window.NaProjectAdmin.UserInterfaceMain;
                if (uiMain?.loadAllQuotations) {
                    const allQuotations = await uiMain.loadAllQuotations();
                    return allQuotations ? allQuotations.length : 0;
                }
            } catch (e) {
                console.warn('[Navigation] Could not determine quotation count', e);
            }
            return 0;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Check Quotation Signed (per-quotation with legacy fallback)
        // ------------------------------------------------------------
        async function checkQuotationSigned() {
            const code = projectData?.projectCode;
            if (!code) return false;

            try {
                const uiMain = window.NaProjectAdmin.UserInterfaceMain;
                if (uiMain?.loadAllQuotations) {
                    const allQuotations = await uiMain.loadAllQuotations();
                    if (!allQuotations || allQuotations.length === 0) return false;

                    const requiresSig = allQuotations.filter(q => q.signatureRequired !== false);
                    if (requiresSig.length === 0) return false;

                    return requiresSig.every(q => {
                        const ref = q.quotationRef;
                        if (ref && sessionStorage.getItem(`naProjectAdmin_sig_quotation_${code}_${ref}`)) {
                            return true;
                        }
                        const legacy = sessionStorage.getItem(`naProjectAdmin_sig_quotation_${code}`);
                        if (legacy) {
                            try {
                                const parsed = JSON.parse(legacy);
                                return !parsed.quotationRef || parsed.quotationRef === ref;
                            } catch (_) { /* ignore */ }
                        }
                        return false;
                    });
                }
            } catch (e) {
                console.warn('[Navigation] Could not check quotation signatures', e);
            }

            // Fallback: legacy single-key check
            return sessionStorage.getItem(`naProjectAdmin_sig_quotation_${code}`) !== null;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Check Terms Signed (Legacy)
        // ------------------------------------------------------------
        async function checkTermsSigned() {
            const signatureRecord = sessionStorage.getItem(
                `naProjectAdmin_sig_terms_${projectData?.projectCode}`
            );
            return signatureRecord !== null;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Check Contract Signed (Multi-Contract)
        // ------------------------------------------------------------
        async function checkContractSigned(contractId) {
            const projectCode = projectData?.projectCode;
            const config = projectData?.config;

            if (!projectCode || !contractId) {
                return false;
            }

            const signatureKey = `naProjectAdmin_sig_contract_${projectCode}_${contractId}`;
            const signatureRecord = sessionStorage.getItem(signatureKey);

            if (signatureRecord) {
                return true;
            }

            const contractLoader = window.NaProjectAdmin.ContractLoader;
            return contractLoader?.isContractSigned(config, contractId) === true;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Get Signature Status
        // ------------------------------------------------------------
        async function getSignatureStatus(config) {
            const quotationSigned = await checkQuotationSigned();

            // Check contract signatures
            const contractLoader = window.NaProjectAdmin.ContractLoader;
            let allContractsSigned = true;
            let anyContractsSigned = false;
            let contractCount = 0;

            if (contractLoader && config?.contracts) {
                const enabledContracts = contractLoader.getEnabledContracts(config);
                contractCount = enabledContracts.length;

                for (const contractId of enabledContracts) {
                    const isSigned = await checkContractSigned(contractId);
                    if (isSigned) {
                        anyContractsSigned = true;
                    } else {
                        allContractsSigned = false;
                    }
                }
            } else {
                // Legacy: check single terms signature
                const termsSigned = await checkTermsSigned();
                allContractsSigned = termsSigned;
                anyContractsSigned = termsSigned;
                contractCount = 1;
            }

            if (quotationSigned && allContractsSigned) {
                return {
                    badge                : 'Complete',
                    badgeClass           : 'nav-menu__badge'
                };
            } else if (quotationSigned || anyContractsSigned) {
                return {
                    badge                : 'Partial',
                    badgeClass           : 'nav-menu__badge nav-menu__badge--warning'
                };
            } else {
                return {
                    badge                : 'Pending',
                    badgeClass           : 'nav-menu__badge nav-menu__badge--error'
                };
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Get Menu Icon Url
        // ------------------------------------------------------------
        function getMenuIconUrl(iconName) {
            return `${MENU_ICON_FOLDER}Icon__NaAdminMenu__${iconName}__.svg`;   // <-- Relative to index.html
        }
        // ---------------------------------------------------------------

        // FUNCTION | Create Menu Item
        // ------------------------------------------------------------
        function createMenuItem(item) {
            const li = document.createElement('li');
            li.className = 'nav-menu__item';

            if (item.type === 'separator') {
                li.className = 'nav-menu__item nav-menu__item--separator';
                li.innerHTML = '<hr style="border: none; border-top: 1px solid var(--App_BorderLight); margin: 0.5rem 0;">';
                return li;
            }

            if (item.type === 'label') {
                li.className = 'nav-menu__item nav-menu__item--label';
                li.innerHTML = `<span class="nav-menu__label">${item.label}</span>`;
                li.style.cssText = 'font-size: 0.7rem; text-transform: uppercase; color: var(--App_TextMuted); padding: 0.5rem 1rem 0.25rem; letter-spacing: 0.05em; font-weight: 600;';
                return li;
            }

            const a = document.createElement('a');
            a.href = '#';
            a.className = 'nav-menu__link';
            a.dataset.action = item.action;
            a.dataset.itemId = item.id;

            if (item.actionData) {
                a.dataset.actionData = item.actionData;
            }

            a.innerHTML = `
                <span class="nav-menu__icon">${item.icon ? `<img class="nav-menu__icon-img" src="${getMenuIconUrl(item.icon)}" alt="">` : ''}</span>
                <span class="nav-menu__text">${item.label}</span>
                ${item.badge ? `<span class="${item.badgeClass || 'nav-menu__badge'}">${item.badge}</span>` : ''}
            `;

            li.appendChild(a);
            return li;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Setup Nav Click Handlers
        // ------------------------------------------------------------
        function setupNavClickHandlers() {
            const navMenu = document.getElementById('nav-menu');
            
            if (!navMenu) return;

            navMenu.addEventListener('click', async (e) => {
                const link = e.target.closest('.nav-menu__link');
                
                if (!link) return;

                e.preventDefault();

                // Hide tutorial overlay when menu item is clicked
                const tutorialOverlay = document.getElementById('menu-tutorial-overlay');
                if (tutorialOverlay) {
                    tutorialOverlay.style.display = 'none';
                }

                const action = link.dataset.action;
                const itemId = link.dataset.itemId;
                const actionData = link.dataset.actionData;

                if (action) {
                    await handleNavAction(action, itemId, actionData);
                }
            });
        }
        // ---------------------------------------------------------------

        // FUNCTION | Handle Nav Action
        // ------------------------------------------------------------
        async function handleNavAction(action, itemId, actionData) {
            console.log(`[Navigation] Action: ${action}`, actionData ? `(${actionData})` : '');

            setActiveItem(itemId);

            // Don't collapse sidebar for PDF download (needs stable layout)
            if (action !== 'downloadPdf') {
                // Auto-close menu after selection (better UX on all platforms)
                collapseSidebar();
            }

            switch (action) {
                case 'showCoverLetter':
                    closeActiveEditor();
                    if (window.NaProjectAdmin.UserInterfaceMain) {
                        await window.NaProjectAdmin.UserInterfaceMain.showCoverLetter();
                    }
                    break;

                case 'showQuotation':
                    closeActiveEditor();
                    if (window.NaProjectAdmin.UserInterfaceMain) {
                        await window.NaProjectAdmin.UserInterfaceMain.showQuotation();
                    }
                    break;

                case 'showQuotationPicker':
                    closeActiveEditor();
                    if (window.NaProjectAdmin.UserInterfaceMain) {
                        await window.NaProjectAdmin.UserInterfaceMain.showQuotationPicker();
                    }
                    break;

                case 'showInvoice':
                    closeActiveEditor();
                    if (window.NaProjectAdmin.UserInterfaceMain) {
                        await window.NaProjectAdmin.UserInterfaceMain.showInvoice();
                    }
                    break;

                case 'showTerms':
                    closeActiveEditor();
                    if (window.NaProjectAdmin.UserInterfaceMain) {
                        await window.NaProjectAdmin.UserInterfaceMain.showTerms();
                    }
                    break;

                case 'showContract':
                    closeActiveEditor();
                    if (window.NaProjectAdmin.UserInterfaceMain && actionData) {
                        await window.NaProjectAdmin.UserInterfaceMain.showContract(actionData);
                    }
                    break;

                case 'showSignatureStatus':
                    closeActiveEditor();
                    if (window.NaProjectAdmin.UserInterfaceMain) {
                        await window.NaProjectAdmin.UserInterfaceMain.showSignatureStatus();
                    }
                    break;

                case 'downloadPdf':
                    if (window.NaProjectAdmin.PdfGenerator) {
                        await window.NaProjectAdmin.PdfGenerator.generatePdf();
                    } else {
                        console.error('[Navigation] PdfGenerator module not loaded');
                        alert('PDF generator not available. Please refresh the page.');
                    }
                    break;

                case 'printDocuments':
                    window.print();
                    break;

                case 'logout':
                    handleLogout();
                    break;

                // Editor Tools Actions (Local Dev Mode Only)
                case 'editProjectConfig':
                    await loadEditorInline('Editor__ProjectConfig__.html');
                    break;

                case 'editQuotation':
                    await loadEditorInline('Editor__QuotationManager__.html');
                    break;

                case 'editInvoices':
                    await loadEditorInline('Editor__InvoiceManager__.html');
                    break;

                case 'editContracts':
                    await loadEditorInline('Editor__ContractManager__.html');
                    break;

                case 'editTerms':
                    await loadEditorInline('Editor__TermsEditor__.html');
                    break;

                case 'openProjectManager':
                    await loadEditorInline('Editor__ProjectIndexBuilder__.html');
                    break;

                default:
                    console.warn(`[Navigation] Unknown action: ${action}`);
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Load Editor Inline
        // ------------------------------------------------------------
        async function loadEditorInline(editorFile) {
            const documentContainer = document.getElementById('document-container');
            
            if (!documentContainer) {
                console.error('[Navigation] Document container not found');
                return;
            }

            // Get current project from URL params (year is auto-detected)
            const params = new URLSearchParams(window.location.search);
            const project = params.get('project') || 'JS01';

            // Build editor URL with project param only (year auto-detected)
            const editorUrl = `04__EditorTools/${editorFile}?project=${project}&embedded=true`;

            console.log(`[Navigation] Loading editor: ${editorUrl}`);

            // Add editor mode class for full-width styling
            documentContainer.classList.add('editor-mode');

            // Add editor mode to parent document-screen for CSS targeting
            const documentScreen = document.getElementById('document-screen');
            if (documentScreen) {
                documentScreen.classList.add('editor-mode-active');
            }

            // Add editor mode to main-content to remove padding
            const mainContent = document.getElementById('main-content');
            if (mainContent) {
                mainContent.classList.add('editor-mode-active');
            }

            // Create iframe container
            documentContainer.innerHTML = `
                <div class="editor-frame-container">
                    <div class="editor-frame-loading">
                        <div class="editor-frame-loading__icon">⚙️</div>
                        <div>Loading Editor...</div>
                    </div>
                    <iframe
                        id="editor-iframe"
                        src="${editorUrl}"
                        class="editor-iframe"
                        onload="this.classList.add('loaded'); this.previousElementSibling.style.display='none';"
                    ></iframe>
                </div>
            `;

            activeEditorFrame = document.getElementById('editor-iframe');

            // Show document screen
            if (documentScreen) {
                documentScreen.style.display = 'block';
            }
        }
        // ---------------------------------------------------------------

        // FUNCTION | Close Active Editor
        // ------------------------------------------------------------
        function closeActiveEditor() {
            if (activeEditorFrame) {
                // Check for unsaved changes in iframe if NaEditorTools exists
                try {
                    const iframeWindow = activeEditorFrame.contentWindow;
                    if (iframeWindow?.NaEditorTools?.hasUnsavedChanges?.()) {
                        const confirmClose = confirm('You have unsaved changes. Are you sure you want to leave?');
                        if (!confirmClose) {
                            return false;
                        }
                    }
                } catch (e) {
                    // Cross-origin or no NaEditorTools - continue
                }

                activeEditorFrame = null;

                // Remove editor mode class from document container
                const documentContainer = document.getElementById('document-container');
                if (documentContainer) {
                    documentContainer.classList.remove('editor-mode');
                }

                // Remove editor mode class from document screen
                const documentScreen = document.getElementById('document-screen');
                if (documentScreen) {
                    documentScreen.classList.remove('editor-mode-active');
                }

                // Remove editor mode class from main-content
                const mainContent = document.getElementById('main-content');
                if (mainContent) {
                    mainContent.classList.remove('editor-mode-active');
                }
            }
            return true;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Set Active Item
        // ------------------------------------------------------------
        function setActiveItem(itemId) {
            // Remove active from all items
            const allLinks = document.querySelectorAll('.nav-menu__link');
            allLinks.forEach(link => {
                link.classList.remove('active');
            });

            // Add active to selected item
            const activeLink = document.querySelector(`[data-item-id="${itemId}"]`);
            if (activeLink) {
                activeLink.classList.add('active');
            }

            currentActiveItem = itemId;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Handle Logout
        // ------------------------------------------------------------
        function handleLogout() {
            const projectCode = window.NaProjectAdmin.App?.getCurrentProject();
            
            if (projectCode) {
                // Clear session
                sessionStorage.removeItem(`naProjectAdmin_session_${projectCode}`);
                sessionStorage.removeItem(`naProjectAdmin_sig_quotation_${projectCode}`);
                sessionStorage.removeItem(`naProjectAdmin_sig_terms_${projectCode}`);
                
                // Clear contract signatures
                const contractLoader = window.NaProjectAdmin.ContractLoader;
                if (contractLoader) {
                    const availableContracts = contractLoader.getAvailableContracts();
                    availableContracts.forEach(contract => {
                        sessionStorage.removeItem(`naProjectAdmin_sig_contract_${projectCode}_${contract.id}`);
                    });
                }
            }

            // Reload page to show login (preserving URL params)
            const currentUrl = window.location.href;
            window.location.href = currentUrl;
        }
        // ---------------------------------------------------------------

        // FUNCTION | Demonstrate Menu (All Platforms)
        // ------------------------------------------------------------
        function demonstrateMenu() {
            const sidebar = document.getElementById('sidebar');
            const mainContent = document.getElementById('main-content');
            const tutorialOverlay = document.getElementById('menu-tutorial-overlay');

            if (!sidebar || !tutorialOverlay) return;

            // Initial delay before starting demonstration
            setTimeout(() => {
                // STEP 1: Ensure menu is OPEN (visible to user)
                sidebar.classList.add('open');
                sidebarOpen = true;
                if (mainContent) {
                    mainContent.classList.remove('expanded');
                }

                // STEP 2: After 1.8 seconds, CLOSE the menu (animate away)
                setTimeout(() => {
                    sidebar.classList.remove('open');
                    sidebarOpen = false;
                    if (mainContent) {
                        mainContent.classList.add('expanded');
                    }

                    // STEP 3: After closing animation, wait 1 second, then show tutorial message
                    setTimeout(() => {
                        tutorialOverlay.style.display = 'block';
                        
                        // STEP 4: Auto-dismiss after 4 seconds (faster animation)
                        // Timeline: 2s solid, 1.5s flashing, 0.5s buffer
                        setTimeout(() => {
                            tutorialOverlay.style.display = 'none';
                        }, 4500);                            // <-- Hide after animation completes
                    }, 1400);                                // <-- Wait for close animation (400ms) + 1s delay
                }, 1800);                                    // <-- Menu visible duration (1.5x slower: 1200ms → 1800ms)
            }, 750);                                         // <-- Initial delay (1.5x slower: 500ms → 750ms)
        }
        // ---------------------------------------------------------------

        // FUNCTION | Refresh Menu Badges
        // ------------------------------------------------------------
        async function refreshMenuBadges() {
            const projectCode = projectData?.projectCode;
            const config = projectData?.config;

            if (projectCode && config) {
                await buildMenu(projectCode, config);
            }
        }
        // ---------------------------------------------------------------

        // API EXPORT | Public Interface
        // ------------------------------------------------------------
        window.NaProjectAdmin = window.NaProjectAdmin || {};
        
        window.NaProjectAdmin.Navigation = {
            initialise               : initialise,
            initialize               : initialise,
            buildMenu                : buildMenu,
            toggleSidebar            : toggleSidebar,
            collapseSidebar          : collapseSidebar,
            expandSidebar            : expandSidebar,
            setActiveItem            : setActiveItem,
            refreshMenuBadges        : refreshMenuBadges,
            isSidebarOpen            : () => sidebarOpen,
            detectLocalDevMode       : detectLocalDevMode,
            loadEditorInline         : loadEditorInline,
            closeActiveEditor        : closeActiveEditor
        };

        // Auto-initialise when DOM ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initialise);
        } else {
            initialise();
        }

        // Mark module as loaded
        if (window.NaProjectAdmin.ModuleDependencyManager) {
            window.NaProjectAdmin.ModuleDependencyManager.markModuleLoaded('Navigation');
        }

    })();

// endregion -----
