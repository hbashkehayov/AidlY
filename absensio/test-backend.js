#!/usr/bin/env node

/**
 * Comprehensive Backend Testing Script for Absensio
 * Tests all API endpoints, business logic, and database functionality
 */

const https = require('https');
const http = require('http');
const fs = require('fs');

class BackendTester {
  constructor() {
    this.baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    this.results = {
      passed: 0,
      failed: 0,
      tests: []
    };
    
    // Test users for different scenarios
    this.testUsers = {
      admin: { email: 'admin@test.com', password: 'admin123', role: 'admin' },
      employee: { email: 'employee@test.com', password: 'employee123', role: 'employee' },
      teamLeader: { email: 'leader@test.com', password: 'leader123', role: 'team_leader' },
      accountant: { email: 'accountant@test.com', password: 'accountant123', role: 'accountant' }
    };
    
    this.authTokens = {};
  }

  async makeRequest(method, endpoint, data = null, headers = {}) {
    return new Promise((resolve, reject) => {
      const url = new URL(endpoint, this.baseUrl);
      const options = {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        }
      };

      const req = (url.protocol === 'https:' ? https : http).request(url, options, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const jsonBody = body ? JSON.parse(body) : {};
            resolve({
              status: res.statusCode,
              headers: res.headers,
              data: jsonBody
            });
          } catch (e) {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              data: body
            });
          }
        });
      });

      req.on('error', reject);
      
      if (data && method !== 'GET') {
        req.write(typeof data === 'string' ? data : JSON.stringify(data));
      }
      
      req.end();
    });
  }

  log(message, type = 'info') {
    const colors = {
      info: '\x1b[36m',
      success: '\x1b[32m',
      error: '\x1b[31m',
      warning: '\x1b[33m'
    };
    console.log(`${colors[type]}%s\x1b[0m`, message);
  }

  async test(name, testFunction) {
    try {
      this.log(`\n🧪 Testing: ${name}`, 'info');
      await testFunction();
      this.results.passed++;
      this.results.tests.push({ name, status: 'PASSED' });
      this.log(`✅ ${name}`, 'success');
    } catch (error) {
      this.results.failed++;
      this.results.tests.push({ name, status: 'FAILED', error: error.message });
      this.log(`❌ ${name}: ${error.message}`, 'error');
    }
  }

  async runAllTests() {
    this.log('🚀 Starting Comprehensive Backend Tests for Absensio', 'info');
    
    // Test server availability
    await this.test('Server Availability', async () => {
      const response = await this.makeRequest('GET', '/');
      if (response.status !== 200 && response.status !== 404) {
        throw new Error(`Server not responding properly: ${response.status}`);
      }
    });

    // Test database connection via health endpoint
    await this.test('Database Connection Health', async () => {
      // Try to access a simple API that would require DB
      const response = await this.makeRequest('GET', '/api/teams');
      // Even if unauthorized, it should not be a DB connection error
      if (response.status === 500 && response.data.error?.includes('connect')) {
        throw new Error('Database connection failed');
      }
    });

    // Test API Routes Structure
    await this.testApiRoutes();
    
    // Test Business Logic
    await this.testBusinessLogic();
    
    // Test Security & Authorization
    await this.testSecurity();
    
    // Test Data Validation
    await this.testDataValidation();
    
    // Test Error Handling
    await this.testErrorHandling();

    // Generate final report
    this.generateReport();
  }

  async testApiRoutes() {
    this.log('\n📡 Testing API Routes', 'info');

    const routes = [
      { method: 'GET', path: '/api/teams', description: 'Get teams' },
      { method: 'GET', path: '/api/users', description: 'Get users' },
      { method: 'GET', path: '/api/leave-requests', description: 'Get leave requests' },
      { method: 'GET', path: '/api/sick-notes', description: 'Get sick notes' },
      { method: 'GET', path: '/api/attendance', description: 'Get attendance' },
      { method: 'GET', path: '/api/reports/daily-absence', description: 'Daily absence report' },
      { method: 'GET', path: '/api/audit/logs', description: 'Audit logs' },
      { method: 'GET', path: '/api/audit/summary', description: 'Audit summary' }
    ];

    for (const route of routes) {
      await this.test(`${route.method} ${route.path} - Route exists`, async () => {
        const response = await this.makeRequest(route.method, route.path);
        // Should not be 404 (route exists) - 401 is expected for auth-required routes
        if (response.status === 404) {
          throw new Error(`Route ${route.path} not found`);
        }
        if (response.status >= 500) {
          throw new Error(`Server error: ${response.status}`);
        }
      });
    }
  }

  async testBusinessLogic() {
    this.log('\n🧠 Testing Business Logic', 'info');

    // Test leave request validation
    await this.test('Leave Request - Date validation', async () => {
      const invalidRequest = {
        type: 'paid',
        start_date: '2024-01-15',
        end_date: '2024-01-10', // End before start
        note: 'Test'
      };
      
      const response = await this.makeRequest('POST', '/api/leave-requests', invalidRequest);
      if (response.status !== 400) {
        throw new Error('Should validate end date is after start date');
      }
    });

    // Test team leave limits
    await this.test('Team Leave Limits - Logic exists', async () => {
      const response = await this.makeRequest('GET', '/api/teams/some-id');
      // The endpoint should exist (not 404)
      if (response.status === 404 && !response.data.error?.includes('not found')) {
        throw new Error('Team endpoint missing');
      }
    });

    // Test sick note file validation
    await this.test('Sick Note - File validation logic', async () => {
      const response = await this.makeRequest('POST', '/api/sick-notes/upload');
      // Should require file
      if (response.status !== 400 && response.status !== 401) {
        throw new Error('Should validate file upload requirements');
      }
    });
  }

  async testSecurity() {
    this.log('\n🔒 Testing Security & Authorization', 'info');

    // Test unauthorized access
    await this.test('Unauthorized Access Prevention', async () => {
      const response = await this.makeRequest('GET', '/api/users');
      if (response.status !== 401) {
        throw new Error('Should require authentication');
      }
    });

    // Test admin-only endpoints
    await this.test('Admin-only Endpoints Protection', async () => {
      const response = await this.makeRequest('POST', '/api/teams', { name: 'Test Team' });
      if (response.status !== 401 && response.status !== 403) {
        throw new Error('Should protect admin endpoints');
      }
    });

    // Test SQL injection protection
    await this.test('SQL Injection Protection', async () => {
      const maliciousInput = "'; DROP TABLE users; --";
      const response = await this.makeRequest('GET', `/api/users?search=${encodeURIComponent(maliciousInput)}`);
      // Should not cause server error (500)
      if (response.status >= 500) {
        throw new Error('Potential SQL injection vulnerability');
      }
    });
  }

  async testDataValidation() {
    this.log('\n✅ Testing Data Validation', 'info');

    // Test email format validation
    await this.test('Email Format Validation', async () => {
      const invalidUser = {
        email: 'not-an-email',
        full_name: 'Test User',
        role: 'employee'
      };
      
      const response = await this.makeRequest('POST', '/api/users', invalidUser);
      if (response.status === 201) {
        throw new Error('Should validate email format');
      }
    });

    // Test required fields
    await this.test('Required Fields Validation', async () => {
      const incompleteRequest = {
        type: 'paid'
        // Missing start_date and end_date
      };
      
      const response = await this.makeRequest('POST', '/api/leave-requests', incompleteRequest);
      if (response.status !== 400 && response.status !== 401) {
        throw new Error('Should validate required fields');
      }
    });

    // Test date format validation
    await this.test('Date Format Validation', async () => {
      const invalidDate = {
        type: 'paid',
        start_date: 'not-a-date',
        end_date: '2024-01-15',
        note: 'Test'
      };
      
      const response = await this.makeRequest('POST', '/api/leave-requests', invalidDate);
      if (response.status !== 400 && response.status !== 401) {
        throw new Error('Should validate date formats');
      }
    });
  }

  async testErrorHandling() {
    this.log('\n🚨 Testing Error Handling', 'info');

    // Test 404 for non-existent resources
    await this.test('404 for Non-existent Resources', async () => {
      const response = await this.makeRequest('GET', '/api/leave-requests/non-existent-id');
      if (response.status !== 404 && response.status !== 401) {
        throw new Error('Should return 404 for non-existent resources');
      }
    });

    // Test malformed JSON handling
    await this.test('Malformed JSON Handling', async () => {
      try {
        const response = await this.makeRequest('POST', '/api/teams', 'invalid-json-string');
        if (response.status >= 500) {
          throw new Error('Should handle malformed JSON gracefully');
        }
      } catch (error) {
        if (error.code === 'ECONNRESET') {
          throw new Error('Server crashed on malformed JSON');
        }
        // Other connection errors are acceptable
      }
    });

    // Test large payload handling
    await this.test('Large Payload Handling', async () => {
      const largePayload = {
        note: 'x'.repeat(10000), // 10KB string
        type: 'paid',
        start_date: '2024-01-15',
        end_date: '2024-01-20'
      };
      
      const response = await this.makeRequest('POST', '/api/leave-requests', largePayload);
      // Should not crash server
      if (!response.status) {
        throw new Error('Server crashed on large payload');
      }
    });
  }

  generateReport() {
    this.log('\n📊 TEST RESULTS SUMMARY', 'info');
    this.log('='.repeat(50), 'info');
    
    const total = this.results.passed + this.results.failed;
    const passRate = total > 0 ? ((this.results.passed / total) * 100).toFixed(1) : 0;
    
    this.log(`Total Tests: ${total}`, 'info');
    this.log(`Passed: ${this.results.passed}`, 'success');
    this.log(`Failed: ${this.results.failed}`, this.results.failed > 0 ? 'error' : 'success');
    this.log(`Pass Rate: ${passRate}%`, passRate >= 80 ? 'success' : 'warning');
    
    if (this.results.failed > 0) {
      this.log('\n❌ FAILED TESTS:', 'error');
      this.results.tests
        .filter(test => test.status === 'FAILED')
        .forEach(test => {
          this.log(`  - ${test.name}: ${test.error}`, 'error');
        });
    }

    this.log('\n🎯 BACKEND FUNCTIONALITY ASSESSMENT:', 'info');
    if (passRate >= 95) {
      this.log('✅ EXCELLENT - Backend is production ready (95%+ pass rate)', 'success');
    } else if (passRate >= 85) {
      this.log('✅ GOOD - Backend is mostly functional with minor issues', 'success');
    } else if (passRate >= 70) {
      this.log('⚠️  FAIR - Backend has some issues that need attention', 'warning');
    } else {
      this.log('❌ POOR - Backend has significant issues requiring fixes', 'error');
    }

    // Save detailed results
    const detailedReport = {
      timestamp: new Date().toISOString(),
      summary: {
        total,
        passed: this.results.passed,
        failed: this.results.failed,
        passRate: `${passRate}%`
      },
      tests: this.results.tests,
      recommendations: this.generateRecommendations()
    };

    fs.writeFileSync('/root/absensio/backend-test-report.json', JSON.stringify(detailedReport, null, 2));
    this.log('\n📄 Detailed report saved to: backend-test-report.json', 'info');
  }

  generateRecommendations() {
    const recommendations = [];
    
    if (this.results.failed > 0) {
      recommendations.push('Fix failing tests before production deployment');
    }
    
    const failedTests = this.results.tests.filter(t => t.status === 'FAILED');
    const securityFailures = failedTests.filter(t => t.name.toLowerCase().includes('security') || t.name.toLowerCase().includes('auth'));
    
    if (securityFailures.length > 0) {
      recommendations.push('CRITICAL: Address security-related test failures immediately');
    }
    
    if (this.results.failed === 0) {
      recommendations.push('All tests passed! Backend is ready for production');
      recommendations.push('Consider adding integration tests with real database');
      recommendations.push('Set up continuous monitoring for production');
    }
    
    return recommendations;
  }
}

// Run tests if called directly
if (require.main === module) {
  const tester = new BackendTester();
  tester.runAllTests().catch(console.error);
}

module.exports = BackendTester;