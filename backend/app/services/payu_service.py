import hashlib
import random
import string
import re
from typing import Dict, Any, Optional
from app.core.config import settings

class PayUService:
    @staticmethod
    def generate_txnid(user_id: int, course_id: int) -> str:
        rand_suffix = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
        return f"LMS{user_id}C{course_id}_{rand_suffix}"[:25]

    @staticmethod
    def clean_amount_str(amount: float) -> str:
        amt = round(float(amount), 2)
        if amt == int(amt):
            return str(int(amt))
        return f"{amt:.2f}"

    @staticmethod
    def calculate_payment_hash(
        key: str,
        txnid: str,
        amount: str,
        productinfo: str,
        firstname: str,
        email: str,
        salt: str,
        udf1: str = "",
        udf2: str = "",
        udf3: str = "",
        udf4: str = "",
        udf5: str = ""
    ) -> str:
        # PayU Formula: sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||SALT)
        hash_seq = f"{key}|{txnid}|{amount}|{productinfo}|{firstname}|{email}|{udf1}|{udf2}|{udf3}|{udf4}|{udf5}||||||{salt}"
        return hashlib.sha512(hash_seq.encode('utf-8')).hexdigest().lower()

    @staticmethod
    def verify_payment_hash(
        form_data: Dict[str, Any],
        salt: str
    ) -> bool:
        """
        PayU Reverse Formula:
        sha512(SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key)
        """
        received_hash = form_data.get("hash", "")
        status = form_data.get("status", "")
        key = form_data.get("key", settings.PAYU_MERCHANT_KEY)
        txnid = form_data.get("txnid", "")
        amount = form_data.get("amount", "")
        productinfo = form_data.get("productinfo", "")
        firstname = form_data.get("firstname", "")
        email = form_data.get("email", "")
        udf1 = form_data.get("udf1", "")
        udf2 = form_data.get("udf2", "")
        udf3 = form_data.get("udf3", "")
        udf4 = form_data.get("udf4", "")
        udf5 = form_data.get("udf5", "")
        additional_charges = form_data.get("additionalCharges", "")

        # Base sequence
        base_seq = f"{salt}|{status}||||||{udf5}|{udf4}|{udf3}|{udf2}|{udf1}|{email}|{firstname}|{productinfo}|{amount}|{txnid}|{key}"

        if additional_charges:
            calc_seq = f"{additional_charges}|{base_seq}"
        else:
            calc_seq = base_seq

        calc_hash = hashlib.sha512(calc_seq.encode('utf-8')).hexdigest().lower()
        return calc_hash == str(received_hash).lower()
