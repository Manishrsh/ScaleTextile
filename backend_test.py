import requests
import sys
import json
from datetime import datetime

class TextileMonitoringAPITester:
    def __init__(self, base_url="https://loom-hub.preview.emergentagent.com"):
        self.base_url = base_url
        self.session_token = None
        self.cookies = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_user = {
            "email": f"test_user_{datetime.now().strftime('%H%M%S')}@example.com",
            "password": "TestPass123!",
            "name": "Test User"
        }

    def run_test(self, name, method, endpoint, expected_status, data=None, use_cookies=True):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        cookies = self.cookies if use_cookies else None

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, cookies=cookies)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, cookies=cookies)

            print(f"   Status: {response.status_code}")
            success = response.status_code == expected_status
            
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    if 'user' in response_data:
                        print(f"   User: {response_data['user'].get('name', 'N/A')}")
                    if 'loom_stats' in response_data:
                        print(f"   Loom Stats: {response_data['loom_stats']}")
                except:
                    pass
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Response: {response.text[:200]}...")

            return success, response.json() if response.headers.get('content-type', '').startswith('application/json') else {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_health_check(self):
        """Test health check endpoint"""
        success, response = self.run_test(
            "Health Check",
            "GET",
            "health",
            200,
            use_cookies=False
        )
        return success

    def test_register(self):
        """Test user registration"""
        success, response = self.run_test(
            "User Registration",
            "POST",
            "api/auth/register",
            200,
            data=self.test_user,
            use_cookies=False
        )
        
        if success and 'session_token' in response:
            self.session_token = response['session_token']
            # Store cookies for subsequent requests
            self.cookies = {'session_token': self.session_token}
            return True
        return False

    def test_login(self):
        """Test user login"""
        success, response = self.run_test(
            "User Login",
            "POST", 
            "api/auth/login",
            200,
            data={
                "email": self.test_user["email"],
                "password": self.test_user["password"]
            },
            use_cookies=False
        )
        
        if success and 'session_token' in response:
            self.session_token = response['session_token']
            self.cookies = {'session_token': self.session_token}
            return True
        return False

    def test_get_user(self):
        """Test get current user"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "api/auth/me",
            200
        )
        return success

    def test_dashboard_overview(self):
        """Test dashboard overview"""
        success, response = self.run_test(
            "Dashboard Overview",
            "GET",
            "api/dashboard/overview",
            200
        )
        return success

    def test_logout(self):
        """Test user logout"""
        success, response = self.run_test(
            "User Logout",
            "POST",
            "api/auth/logout",
            200
        )
        return success

def main():
    # Setup
    tester = TextileMonitoringAPITester()
    
    print("🚀 Starting Textile Monitoring SaaS API Tests")
    print(f"📡 Base URL: {tester.base_url}")
    print(f"👤 Test User: {tester.test_user['email']}")
    
    # Run tests in sequence
    print("\n" + "="*60)
    print("🔧 BASIC CONNECTIVITY TESTS")
    print("="*60)
    
    if not tester.test_health_check():
        print("❌ Health check failed, stopping tests")
        return 1

    print("\n" + "="*60)
    print("🔐 AUTHENTICATION TESTS")
    print("="*60)
    
    if not tester.test_register():
        print("❌ Registration failed, stopping tests")
        return 1

    if not tester.test_get_user():
        print("❌ Get user failed, stopping tests")
        return 1

    print("\n" + "="*60)
    print("📊 DASHBOARD TESTS")
    print("="*60)
    
    if not tester.test_dashboard_overview():
        print("❌ Dashboard overview failed")

    print("\n" + "="*60)
    print("🚪 LOGOUT TESTS")
    print("="*60)
    
    if not tester.test_logout():
        print("❌ Logout failed")

    # Test login after logout
    print("\n🔄 Testing login with existing user...")
    if not tester.test_login():
        print("❌ Login with existing user failed")

    # Print results
    print("\n" + "="*60)
    print("📋 TEST SUMMARY")
    print("="*60)
    print(f"📊 Tests passed: {tester.tests_passed}/{tester.tests_run}")
    success_rate = (tester.tests_passed / tester.tests_run) * 100 if tester.tests_run > 0 else 0
    print(f"✅ Success rate: {success_rate:.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} test(s) failed")
    
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())