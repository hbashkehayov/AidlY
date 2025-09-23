#!/usr/bin/env node

/**
 * Performance testing script for Absensio API endpoints
 * Run with: node scripts/performance-test.js
 */

const https = require('https');
const http = require('http');

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

// Test configuration
const TESTS = [
  {
    name: 'Dashboard Data API',
    path: '/api/dashboard/user-data',
    method: 'GET',
    expectedTime: 2000, // 2 seconds
  },
  {
    name: 'Leave Requests API',
    path: '/api/leave-requests',
    method: 'GET',
    expectedTime: 1000, // 1 second
  },
  {
    name: 'Calendar Data API', 
    path: '/api/leave-requests?status=approved&start_date=2024-01-01&end_date=2024-12-31',
    method: 'GET',
    expectedTime: 1500, // 1.5 seconds
  },
  {
    name: 'Daily Absence Report',
    path: '/api/reports/daily-absence',
    method: 'GET', 
    expectedTime: 800, // 800ms
  }
];

function makeRequest(url, method = 'GET') {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const requestModule = url.startsWith('https:') ? https : http;
    
    const req = requestModule.request(url, { method }, (res) => {
      let data = '';
      
      res.on('data', chunk => {
        data += chunk;
      });
      
      res.on('end', () => {
        const endTime = Date.now();
        const duration = endTime - startTime;
        
        resolve({
          statusCode: res.statusCode,
          duration,
          dataSize: data.length,
          success: res.statusCode >= 200 && res.statusCode < 400
        });
      });
    });
    
    req.on('error', reject);
    req.setTimeout(10000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    
    req.end();
  });
}

async function runTest(test) {
  const url = `${BASE_URL}${test.path}`;
  console.log(`\nTesting: ${test.name}`);
  console.log(`URL: ${url}`);
  
  try {
    const result = await makeRequest(url, test.method);
    const passed = result.success && result.duration <= test.expectedTime;
    
    console.log(`Status: ${result.statusCode}`);
    console.log(`Duration: ${result.duration}ms`);
    console.log(`Expected: ≤${test.expectedTime}ms`);
    console.log(`Data Size: ${result.dataSize} bytes`);
    console.log(`Result: ${passed ? '✅ PASS' : '❌ FAIL'}`);
    
    if (!passed) {
      if (!result.success) {
        console.log(`❌ Request failed with status ${result.statusCode}`);
      } else if (result.duration > test.expectedTime) {
        console.log(`❌ Too slow: ${result.duration}ms > ${test.expectedTime}ms`);
      }
    }
    
    return {
      ...test,
      ...result,
      passed
    };
    
  } catch (error) {
    console.log(`❌ ERROR: ${error.message}`);
    return {
      ...test,
      error: error.message,
      passed: false,
      duration: null
    };
  }
}

async function runAllTests() {
  console.log('🚀 Starting Performance Tests...');
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Target: All endpoints should load within 2 seconds`);
  console.log('=' * 60);
  
  const results = [];
  
  for (const test of TESTS) {
    const result = await runTest(test);
    results.push(result);
    
    // Wait between tests to avoid overwhelming the server
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  // Summary
  console.log('\n' + '=' * 60);
  console.log('📊 PERFORMANCE TEST SUMMARY');
  console.log('=' * 60);
  
  const passed = results.filter(r => r.passed).length;
  const failed = results.length - passed;
  const avgDuration = results
    .filter(r => r.duration)
    .reduce((sum, r) => sum + r.duration, 0) / results.filter(r => r.duration).length;
  
  console.log(`Total Tests: ${results.length}`);
  console.log(`Passed: ${passed} ✅`);
  console.log(`Failed: ${failed} ❌`);
  console.log(`Average Response Time: ${avgDuration ? Math.round(avgDuration) : 'N/A'}ms`);
  console.log(`Overall Result: ${failed === 0 ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED'}`);
  
  // Detailed results
  console.log('\nDetailed Results:');
  results.forEach(result => {
    const status = result.passed ? '✅' : '❌';
    const duration = result.duration ? `${result.duration}ms` : 'ERROR';
    console.log(`${status} ${result.name}: ${duration}`);
  });
  
  // Performance recommendations
  if (failed > 0) {
    console.log('\n🔧 RECOMMENDATIONS:');
    results.filter(r => !r.passed).forEach(result => {
      if (result.duration > result.expectedTime) {
        console.log(`- Optimize ${result.name}: Currently ${result.duration}ms, target ${result.expectedTime}ms`);
      }
    });
    
    console.log('- Consider adding database indexes');
    console.log('- Review API query complexity');
    console.log('- Add caching layers');
    console.log('- Optimize frontend bundle size');
  }
  
  process.exit(failed > 0 ? 1 : 0);
}

// Run tests
runAllTests().catch(error => {
  console.error('Test runner failed:', error);
  process.exit(1);
});