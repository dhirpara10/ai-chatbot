# Build from the REPO ROOT so both /backend and /widget are in the image
# (the server serves the widget from ../widget).
FROM node:22-slim

WORKDIR /app

# Install backend dependencies first (better layer caching).
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev

# Copy the app: backend code + the widget it serves.
COPY backend ./backend
COPY widget ./widget

# The server reads PORT from the environment (defaults to 3000).
WORKDIR /app/backend
EXPOSE 3000
CMD ["npm", "start"]
