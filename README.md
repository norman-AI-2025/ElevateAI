Markdown
# ElevateAI (Kinematix)
A full-stack biomechanics dashboard that utilizes AI and computer vision to track, analyze, and score Countermovement Jumps (CMJ) in real-time.

## Features
* **Live Kinematic Tracking:** Leverages Google MediaPipe for real-time skeleton pose estimation and dynamic pixel-to-meter calibration.
* **Physics Engine:** Calculates Max Power, Reactive Strength Index (RSI), and Peak Ground Reaction Force using NumPy-derived kinematics.
* **AI Coach:** Integrated Gemini AI backend to analyze performance trends and provide contextual athlete feedback.

## Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/athlete-performance-indicator.git
   ```
Navigate into the directory and install the required Python dependencies:

Bash
pip install fastapi uvicorn google-genai pandas numpy mediapipe
Create a .env file in the root directory and add your Google Gemini API key:

Plaintext
GEMINI_API_KEY=your_api_key_here
Usage
Start the local server using Uvicorn:

```bash
ELEVATE_LOCAL_DATA=1 ./venv/bin/uvicorn backend.main:app --reload
```
Open your browser and navigate to http://localhost:8000 to launch the dashboard and set up your athlete profile.

Local mode saves new jumps in `data/elevate_local.sqlite3` and uses `data/athlete_results.csv` as a labeled preview until you save a jump. Omit `ELEVATE_LOCAL_DATA=1` to use the configured Supabase project. If you preview the frontend with VS Code Live Server, keep FastAPI running on port 8000 to record and save jumps.
