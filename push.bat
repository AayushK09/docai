@echo off
:: Usage: push.bat <dockerhub-username>
:: Example: push.bat johndoe

set USERNAME=%1
if "%USERNAME%"=="" (
  echo Usage: push.bat ^<dockerhub-username^>
  exit /b 1
)

set TAG=latest

echo Building backend...
docker build -f docker/Dockerfile.backend -t %USERNAME%/docai-backend:%TAG% .

echo Building frontend...
docker build -f docker/Dockerfile.frontend -t %USERNAME%/docai-frontend:%TAG% .

echo Pushing to Docker Hub...
docker push %USERNAME%/docai-backend:%TAG%
docker push %USERNAME%/docai-frontend:%TAG%

echo Done! Images pushed:
echo   %USERNAME%/docai-backend:%TAG%
echo   %USERNAME%/docai-frontend:%TAG%
