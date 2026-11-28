# ORBIT music visualizer

The user authorized the entire build after selecting the Instagram ORBIT reference and providing King Gnu's 白日 MP3. Build in this repository, using that complete audio recording. No further design questions are needed.

Visual direction: cool off-white (#f5f6f8), blue (#0759ed), periwinkle (#8da3f0), graphite (#202834), gray (#86909c). Airy outer margins frame a dense visual instrument. Use a clean sans serif for navigation and monospaced small labels for actual visual telemetry. Main stage: large diamond/pixel generative composition at left, original monochrome illustration with scan lines at right. A wide piano roll and two compact visual monitors sit below. A persistent transport carries the song and playback controls. Responsive layouts retain the full experience on mobile.

Native Canvas + Web Audio is preferred over Three.js because the reference is two dimensional. React + TypeScript + Vite manages controls and lifecycle. AudioContext time and the HTML audio element drive visuals. Offline FFT analysis generates a waveform and estimated pitch events from the supplied MP3; these are explicitly labeled as estimates, not source MIDI. File import repeats analysis locally without uploading the replacement audio.

Required behavior: play/pause, seeking, restart, 10-second jumps, repeat, volume/mute, local audio import, visual mode and intensity, fullscreen, reduced motion, visible focus, loading/error states. Never autoplay. Release object URLs, Web Audio connections, observers and animation frames on cleanup. Never draw randomly fabricated note events when analysis is unavailable.

Approaches considered: a pre-rendered movie would not provide live interactions; a 3D framework adds unnecessary weight; Canvas and Web Audio provide direct, efficient control. Use the latter. Deploy this application to GitHub Pages under the repository subpath.

Verification: signal analysis tests on known sine waves and silence, type checking and production build, browser testing of actual audio playback/seek/repeat/volume/import, screenshot inspection at desktop and mobile, and GitHub Pages deployment confirmation.
