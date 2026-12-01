from django import template

from ads.models import Ad
from earnings.models import Withdrawal

register = template.Library()


@register.simple_tag
def nav_counts():
    """What is waiting for the admin team, shown beside the menu and on the dashboard."""
    return {
        "ads": Ad.objects.filter(status=Ad.Status.PENDING).count(),
        "withdrawals": Withdrawal.objects.filter(status=Withdrawal.Status.PENDING).count(),
    }
