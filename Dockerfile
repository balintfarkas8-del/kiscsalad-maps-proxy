# Fej nélküli Chrome-ot tartalmazó hivatalos Playwright kép
FROM mcr.microsoft.com/playwright:v1.48.0-jammy

WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./

ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
