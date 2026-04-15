🐰 FocusNow — Website Blocker Extension

FocusNow is a Chrome extension designed to help you stay focused by blocking distracting websites. It supports both traditional websites and modern Single Page Applications (SPA), ensuring a more reliable blocking experience.

Features:
Block any website you choose /
Optional scheduling (block only during specific times)/
/Smart blocking for SPA-based sites (like Twitter/X)/
Dual-layer blocking system:
Network-level blocking (declarativeNetRequest)
Runtime detection (content.js)/
Unlock confirmation system (prevents impulsive disabling)

📂 Project Structure
├── manifest.json
├── background.js
├── content.js
├── popup.js
├── rules.json
├── blocked.html

🛠️ Installation
Clone this repository:
git clone https://github.com/your-username/focusnow.git
Open Chrome and go to:
chrome://extensions/
Enable Developer Mode
Click Load unpacked
Select the project folder
