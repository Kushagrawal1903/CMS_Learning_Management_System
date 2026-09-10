import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Lock, 
  Tag, 
  CheckCircle2, 
  CreditCard, 
  GraduationCap, 
  ArrowLeft,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { api } from '../api/client';
import { CourseDetail, PayUCheckoutForm } from '../types';
import { useAuth } from '../context/AuthContext';
import { PayUModal } from '../components/PayUModal';

export const Checkout: React.FC = () => {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [couponCode, setCouponCode] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState(0);
  const [couponSuccess, setCouponSuccess] = useState('');
  const [couponError, setCouponError] = useState('');
  const [isInitiating, setIsInitiating] = useState(false);
  const [payuForm, setPayuForm] = useState<PayUCheckoutForm | null>(null);

  useEffect(() => {
    if (!user) {
      navigate(`/login?redirect=/checkout/${courseId}`);
      return;
    }
    fetchCourse();
  }, [courseId, user]);

  const fetchCourse = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/courses/${courseId}`);
      setCourse(res.data);
    } catch (e) {
      console.error('Failed to load course for checkout', e);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    setCouponSuccess('');
    const code = couponCode.trim().toUpperCase();

    if (!course) return;
    const basePrice = course.discounted_price > 0 ? course.discounted_price : course.price;

    if (code === 'CAMPUS100' || code === 'FREEPASS') {
      setAppliedDiscount(basePrice);
      setCouponSuccess('100% Institutional Scholarship Applied!');
    } else if (code === 'CAMPUS50') {
      setAppliedDiscount(basePrice * 0.5);
      setCouponSuccess('50% Student Discount Applied!');
    } else {
      setCouponError('Invalid coupon code. Try CAMPUS50 or CAMPUS100');
    }
  };

  const handleProceedPayment = async () => {
    if (!course || !user) return;
    try {
      setIsInitiating(true);
      const basePrice = course.discounted_price > 0 ? course.discounted_price : course.price;
      const finalPrice = Math.max(0, basePrice - appliedDiscount);

      if (finalPrice === 0) {
        // Direct free enrollment
        const res = await api.post('/payments/free-enroll', { course_id: course.id });
        navigate(`/learn/${course.slug}?payment=success`);
        return;
      }

      // Call PayU Initiate
      const res = await api.post('/payments/payu/initiate', {
        course_id: course.id,
        coupon_code: couponSuccess ? couponCode.toUpperCase() : null
      });

      setPayuForm(res.data);
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to initiate PayU payment');
    } finally {
      setIsInitiating(false);
    }
  };

  if (loading || !course) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center">
        <Loader2 className="h-10 w-10 text-[#993318] mx-auto animate-spin mb-4" />
        <p className="text-slate-500 font-medium">Preparing secure checkout...</p>
      </div>
    );
  }

  const basePrice = course.discounted_price > 0 ? course.discounted_price : course.price;
  const finalPrice = Math.max(0, basePrice - appliedDiscount);

  return (
    <div className="min-h-screen bg-slate-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Top Back Link */}
        <Link
          to={`/course/${course.slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#993318] mb-6 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to course details
        </Link>

        <h1 className="text-3xl font-black text-slate-900 mb-8">Secure Checkout</h1>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Order Summary */}
          <div className="md:col-span-7 bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm space-y-6">
            <h3 className="font-bold text-lg text-slate-900 border-b border-slate-100 pb-4">
              Order Summary
            </h3>

            {/* Course Card Summary */}
            <div className="flex items-center gap-4">
              <img
                src={course.thumbnail_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800'}
                alt={course.title}
                className="w-24 h-16 object-cover rounded-xl shrink-0"
              />
              <div>
                <h4 className="font-bold text-sm text-slate-900 line-clamp-2">{course.title}</h4>
                <p className="text-xs text-slate-500 mt-1">Instructor: {course.instructor?.full_name || 'Campus Faculty'}</p>
              </div>
            </div>

            {/* User Billing Identity */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-1">
              <div className="text-xs font-bold text-slate-500 uppercase">Billing Scholar</div>
              <div className="text-sm font-bold text-slate-900">{user?.full_name}</div>
              <div className="text-xs text-slate-600">{user?.email}</div>
              {user?.is_college_student && (
                <div className="text-[11px] font-bold text-emerald-700 pt-1 flex items-center gap-1">
                  <GraduationCap className="h-3.5 w-3.5" /> College Student Verified
                </div>
              )}
            </div>

            {/* Coupon Code Input */}
            <form onSubmit={handleApplyCoupon} className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">Promotional Coupon / Campus Scholarship</label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Tag className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Enter code (e.g. CAMPUS50)"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs uppercase font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#993318]/20"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors"
                >
                  Apply
                </button>
              </div>
              {couponSuccess && <p className="text-xs font-bold text-emerald-600">{couponSuccess}</p>}
              {couponError && <p className="text-xs font-bold text-red-600">{couponError}</p>}
            </form>
          </div>

          {/* Right Column: Price Breakdown & PayU Trigger */}
          <div className="md:col-span-5 bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm space-y-6">
            <h3 className="font-bold text-lg text-slate-900 border-b border-slate-100 pb-4">
              Payment Breakdown
            </h3>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Original Course Fee</span>
                <span>₹{course.price}</span>
              </div>

              {course.discounted_price > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Special Launch Discount</span>
                  <span>-₹{course.price - course.discounted_price}</span>
                </div>
              )}

              {appliedDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Coupon Discount</span>
                  <span>-₹{appliedDiscount.toFixed(2)}</span>
                </div>
              )}

              <div className="flex justify-between text-base font-black text-slate-900 pt-3 border-t border-slate-100">
                <span>Total Amount Payable</span>
                <span className="text-xl text-[#993318]">₹{finalPrice.toFixed(2)}</span>
              </div>
            </div>

            {/* PayU Action Button */}
            <button
              onClick={handleProceedPayment}
              disabled={isInitiating}
              className="w-full py-4 px-6 rounded-2xl font-bold text-sm text-white bg-[#993318] hover:bg-[#802912] active:bg-[#681f0b] shadow-xl shadow-[#993318]/25 transition-all flex items-center justify-center gap-2 hover:scale-[1.02] disabled:opacity-70"
            >
              {isInitiating ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : finalPrice === 0 ? (
                <span>Complete Free Enrollment</span>
              ) : (
                <>
                  <CreditCard className="h-5 w-5" />
                  <span>Pay with PayU Gateway</span>
                </>
              )}
            </button>

            {/* Security Guarantee */}
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>256-Bit Encrypted PayU Checkout</span>
            </div>
          </div>

        </div>
      </div>

      {/* PayU Auto-Submit Form Modal */}
      {payuForm && (
        <PayUModal
          formData={payuForm}
          onCancel={() => setPayuForm(null)}
        />
      )}
    </div>
  );
};
