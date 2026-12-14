import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/home.css';
import './styles/admin.css';
import './styles/flat-grid.css';

import { validateConfig } from './config.js';
import { mountAdminPanel } from './components/AdminPanel.js';

function bootstrapAdmin() {
  const root = document.getElementById('admin-app');
  if (!root) return;

  const configStatus = validateConfig();
  if (!configStatus.valid) {
    configStatus.warnings.forEach((warning) => console.warn('[CinemaTarbiat Config]', warning));
  }

  mountAdminPanel(root, { backHref: './' });
}

bootstrapAdmin();
