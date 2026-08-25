FROM node:22-alpine

WORKDIR /app

# Install openssl for Prisma engine and dumb-init for signal handling
RUN apk add --no-cache openssl dumb-init

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy prisma schema
COPY prisma ./prisma

# Generate Prisma client
RUN npx prisma generate

# Copy source code
COPY . .

# Compile TypeScript to JavaScript in dist/
RUN npx tsc

# Create uploads directory
RUN mkdir -p /app/uploads

EXPOSE 4000

ENTRYPOINT ["dumb-init", "--"]

# Run schema push and start compiled server
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/server.js"]
