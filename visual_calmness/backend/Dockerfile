# ---- build ----
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src src
RUN mvn -q -B package && cp target/plexus-backend-*.jar /app.jar

# ---- run ----
FROM eclipse-temurin:21-jre
RUN useradd --system --uid 1001 plexus
USER plexus
COPY --from=build /app.jar /app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app.jar"]
