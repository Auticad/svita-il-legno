# Immagine unica: frontend React compilato + backend Spring Boot che lo serve (porta 8090).
# Costruzione a tre stadi, dal contesto della radice del repository:  docker build -t svita-il-legno .

# 1. frontend
FROM node:22-alpine AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY levels /app/levels
COPY frontend ./
RUN npm run build

# 2. backend (il frontend compilato finisce in static/, servito da Spring Boot)
FROM maven:3.9-eclipse-temurin-21 AS jar
WORKDIR /app
COPY backend/pom.xml backend/pom.xml
COPY levels levels
COPY backend/src backend/src
COPY --from=web /app/frontend/dist backend/src/main/resources/static
RUN mvn -q -f backend/pom.xml -DskipTests package

# 3. runtime
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S svita && adduser -S svita -G svita
WORKDIR /app
COPY --from=jar /app/backend/target/svita-il-legno-backend-*.jar app.jar
USER svita
ENV PORT=8090 JAVA_OPTS="-XX:MaxRAMPercentage=75"
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:8090/api/health || exit 1
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
