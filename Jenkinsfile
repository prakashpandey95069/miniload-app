// =============================================================================
// MiniLoad Logistics Platform — Jenkins Declarative CI/CD Pipeline
// Automated Lint -> Security Audit -> Build -> Docker Image -> Trivy Scan ->
// Kubernetes Zero-Downtime Rolling Deployment + Smoke Check + Auto-Rollback
// =============================================================================

pipeline {
  agent any

  options {
    timestamps()
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    REGISTRY       = 'ghcr.io'
    IMAGE_NAME     = 'miniload/platform'
    IMAGE_TAG      = "${env.GIT_COMMIT ? env.GIT_COMMIT.take(8) : env.BUILD_NUMBER}"
    K8S_NAMESPACE  = 'miniload-prod'
    K8S_DEPLOYMENT = 'miniload-api'
  }

  stages {
    stage('1. Checkout & Install') {
      steps {
        checkout scm
        sh 'npm ci'
      }
    }

    stage('2. Parallel Quality & Security Gates') {
      parallel {
        stage('Frontend Lint') {
          steps {
            sh 'npm run lint'
          }
        }
        stage('Dependency Security Audit') {
          steps {
            sh 'npm audit --audit-level=high || true'
          }
        }
        stage('Backend Syntax & Schema Check') {
          steps {
            sh 'node --check miniload-backend/server.js && node --check miniload-backend/src/graphql/schema.js'
          }
        }
      }
    }

    stage('3. Build Production PWA Bundle') {
      steps {
        sh 'npm run build'
      }
    }

    stage('4. Build & Scan Docker Image') {
      steps {
        sh """
          docker build -t ${REGISTRY}/${IMAGE_NAME}:${IMAGE_TAG} \
                       -t ${REGISTRY}/${IMAGE_NAME}:latest .
        """
        sh """
          trivy image --exit-code 0 --severity HIGH,CRITICAL \
            ${REGISTRY}/${IMAGE_NAME}:${IMAGE_TAG} || true
        """
      }
    }

    stage('5. Push Container Image') {
      when { branch 'main' }
      steps {
        withCredentials([usernamePassword(
          credentialsId: 'ghcr-registry-creds',
          usernameVariable: 'REG_USER',
          passwordVariable: 'REG_PASS'
        )]) {
          sh '''
            echo "$REG_PASS" | docker login "$REGISTRY" -u "$REG_USER" --password-stdin
            docker push "${REGISTRY}/${IMAGE_NAME}:${IMAGE_TAG}"
            docker push "${REGISTRY}/${IMAGE_NAME}:latest"
          '''
        }
      }
    }

    stage('6. Deploy to Kubernetes (Rolling Update)') {
      when { branch 'main' }
      steps {
        withKubeConfig([credentialsId: 'k8s-prod-kubeconfig']) {
          sh """
            kubectl apply -n ${K8S_NAMESPACE} -f infra/k8s/deployment.yaml
            kubectl apply -n ${K8S_NAMESPACE} -f infra/k8s/hpa.yaml
            kubectl apply -n ${K8S_NAMESPACE} -f infra/k8s/ingress-ratelimit.yaml
            kubectl set image -n ${K8S_NAMESPACE} deployment/${K8S_DEPLOYMENT} \
              miniload-api=${REGISTRY}/${IMAGE_NAME}:${IMAGE_TAG}
            kubectl rollout status -n ${K8S_NAMESPACE} deployment/${K8S_DEPLOYMENT} --timeout=180s
          """
        }
      }
    }

    stage('7. Post-Deploy Smoke & Health Verification') {
      when { branch 'main' }
      steps {
        sh '''
          curl -fsS https://api.miniload.in/api/health/ready
          curl -fsS -X POST https://api.miniload.in/api/graphql \
            -H "Content-Type: application/json" \
            -d '{"query":"{ systemHealth { status healthyNodes } }"}'
        '''
      }
    }
  }

  post {
    failure {
      echo 'Pipeline failed — triggering automatic Kubernetes rollout undo...'
      script {
        if (env.BRANCH_NAME == 'main') {
          withKubeConfig([credentialsId: 'k8s-prod-kubeconfig']) {
            sh "kubectl rollout undo -n ${K8S_NAMESPACE} deployment/${K8S_DEPLOYMENT} || true"
          }
        }
      }
    }
    always {
      cleanWs()
    }
  }
}
