# Evaluation container for SkillLab: runs candidate code and tests with no network.
FROM node:24-slim
WORKDIR /lab
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force \
 && mkdir -p node_modules/.vite-temp node_modules/.vite node_modules/.vitest
ENV HOME=/tmp
WORKDIR /lab/run
