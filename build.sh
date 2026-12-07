#!/bin/sh
# Builds extension.js from the parts in src/ (Roam loads extension.js).
# Add-ons (on the labs branch) are one file each, src/x_<name>.js, added after the core parts.
cd "$(dirname "$0")"
cat src/a_core.js src/b_ops.js src/c_parts.js src/d_views.js src/e_events.js src/f_css.js $(ls src/x_*.js 2>/dev/null) > extension.js
echo 'export default { onload, onunload };' >> extension.js
