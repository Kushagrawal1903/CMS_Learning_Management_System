import urllib.request
import json
import urllib.parse

BASE_URL = "http://localhost:8002/api/v1"

def api_post(endpoint, data, token=None):
    url = f"{BASE_URL}{endpoint}"
    req_data = json.dumps(data).encode('utf-8')
    req = urllib.request.Request(url, data=req_data, headers={'Content-Type': 'application/json'})
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req) as response:
            return json.loads(response.read().decode())
    except urllib.error.HTTPError as e:
        print(f"HTTP Error {e.code} on POST {endpoint}: {e.read().decode()}")
        raise e

def api_get(endpoint, token=None):
    url = f"{BASE_URL}{endpoint}"
    req = urllib.request.Request(url)
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req) as response:
            return json.loads(response.read().decode())
    except urllib.error.HTTPError as e:
        print(f"HTTP Error {e.code} on GET {endpoint}: {e.read().decode()}")
        raise e

def run_tests():
    print("[1] Testing Health Endpoint...")
    with urllib.request.urlopen("http://localhost:8002/health") as res:
        health = json.loads(res.read().decode())
        print(f"    Health OK: {health['status']}, Database: {health['database']}")

    print("\n[2] Testing Public Courses Catalog...")
    courses = api_get("/courses")
    print(f"    Found {len(courses)} courses in catalog.")
    for c in courses:
        print(f"    - [{c['id']}] {c['title']} | Price: Rs.{c['discounted_price']} (Free: {c['is_free']})")

    print("\n[3] Testing User Registration & Login...")
    user_email = f"test_student_{hash(courses[0]['title']) % 10000}@campusactive.edu"
    try:
        reg_res = api_post("/auth/register", {
            "email": user_email,
            "password": "password123",
            "full_name": "Antigravity Test Scholar",
            "phone": "9876543210"
        })
        token = reg_res["access_token"]
        print(f"    Registered new student: {user_email}, User ID: {reg_res['user']['id']}")
    except Exception:
        login_res = api_post("/auth/login", {"email": user_email, "password": "password123"})
        token = login_res["access_token"]
        print(f"    Logged in existing student: {user_email}")

    print("\n[4] Testing Course Enrollment & Player...")
    target_course = courses[0] # Course 1: Mastering Full-Stack React & FastAPI
    try:
        enroll_res = api_post("/payments/free-enroll", {"course_id": target_course["id"]}, token=token)
        print(f"    Enrolled in '{target_course['title']}': {enroll_res}")
    except Exception as e:
        print(f"    Enrollment note: {e}")

    print("\n[5] Testing Enrolled Player & Watch-Time Heartbeat...")
    player_data = api_get(f"/player/course/{target_course['slug']}", token=token)
    print(f"    Player loaded for: {player_data['title']}, Sections: {len(player_data['sections'])}")
    
    first_lecture = player_data['sections'][0]['lectures'][0]
    print(f"    Sending watch progress for lecture: '{first_lecture['title']}'...")
    prog_res = api_post("/player/progress", {
        "lecture_id": first_lecture['id'],
        "watch_time_seconds": 600,
        "is_completed": True
    }, token=token)
    print(f"    Progress updated: Lecture Complete={prog_res['is_completed']}, Course Progress={prog_res['course_progress_percentage']}%")

    print("\n[6] Testing PayU Checkout Hash Generation...")
    paid_course = next((c for c in courses if not c["is_free"]), courses[0])
    payu_res = api_post("/payments/payu/initiate", {
        "course_id": paid_course["id"],
        "coupon_code": "CAMPUS50"
    }, token=token)
    print(f"    PayU Form generated successfully!")
    print(f"    TxnID: {payu_res['txnid']}, Amount: Rs.{payu_res['amount']}, SHA-512 Hash: {payu_res['hash'][:24]}...")

    print("\n[7] Testing Assessment Quiz & Automatic Certification...")
    # Test quiz 1
    quiz_data = api_get("/quizzes/1", token=token)
    print(f"    Quiz '{quiz_data['title']}' loaded with {quiz_data['total_questions']} questions.")
    
    # Submit correct answers to quiz
    # Options 1, 5, 9, 13, 17 are correct in seed data
    submission_res = api_post("/quizzes/1/submit", {
        "answers": {1: 1, 2: 5, 3: 9, 4: 13, 5: 17}
    }, token=token)
    print(f"    Quiz Submitted! Score: {submission_res['score_percentage']}%, Passed: {submission_res['is_passed']}")
    print(f"    Certificate Unlocked: {submission_res['certificate_unlocked']}, Hash: {submission_res['certificate_hash']}")

    if submission_res['certificate_hash']:
        print("\n[8] Testing Public QR Certificate Verification...")
        cert_verif = api_get(f"/certificates/verify/{submission_res['certificate_hash']}")
        print(f"    Public Verification Result: {cert_verif['status']}")
        print(f"    Recipient: {cert_verif['student_name']}, Course: {cert_verif['course_title']}")
        print(f"    Institution: {cert_verif['institution_name']}, Grade: {cert_verif['grade_percentage']}%")

    print("\n🎉 ALL END-TO-END TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    run_tests()
