# Test Case Results

| Test | Feature | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| API foundation | Health/error envelope | Consistent response shapes | Consistent | Pass |
| Government access | Role restriction | Farmers denied | Farmers denied | Pass |
| Farm ownership | Farm retrieval | Owner sees only owned farms | Owner-scoped in API | Pass |
| Government count | Farmer statistics | Count only farmer profiles | Corrected route to filter role | Pass |
| Harvest validation | Invented metrics | Rejects unknown measurements | Validation returns 400 | Pass |
| Verification workflow | Government approval | Role changes only after approved decision | Pass | Pass |
| Marketplace | Listing/enquiry | Farmer and buyer flows enforced | Pass | Pass |
| Storage/logistics | Role creation | Matching roles only | Pass | Pass |
| AI privacy | Conversation access | Other users receive 404 | Pass | Pass |
| Maps fallback | Missing browser key | No fabricated key/location | Pass | Pass |
| WhatsApp fallback | Missing credentials | Clearly labelled fallback, no delivery claim | Pass | Pass |
| WhatsApp webhook | Missing verify token | Challenge rejected | Pass | Pass |
| Web login | Responsive rendering | Usable desktop/mobile layout | Passed at 390px and desktop | Pass |
| Registration validation | Invalid email, phone and password | Inline field errors displayed | Inline errors shown | Pass |
| Protected route | Unauthenticated dashboard access | Redirect to login | Redirected to login | Pass |
| Invalid login | Wrong credentials | Generic safe error | Generic invalid credentials message shown | Pass |
| API readiness | Supabase profile query | Returns ready only when database responds | Fake Supabase readiness test passes | Pass |
