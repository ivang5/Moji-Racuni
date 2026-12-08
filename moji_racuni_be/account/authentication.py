def user_authentication_rule(user):
    """
    Pravilo simplejwt-a (USER_AUTHENTICATION_RULE) za prijavu i refresh: tokene dobija samo aktivan
    nalog sa potvrđenom email adresom.
    """
    return user is not None and user.is_active and user.emailVerified
