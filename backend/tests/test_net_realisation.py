from app.main import net_realisation
from app.schemas import NetOption


def test_net_realisation_prefers_highest_net_not_headline_price():
    options = [
        NetOption(name='Mandi A', quantity=10, unit='quintal', selling_price=2000, transport=700, loading=180, handling=120),
        NetOption(name='Mandi B', quantity=10, unit='quintal', selling_price=2200, transport=1000, loading=300, handling=200, commission=1000),
        NetOption(name='Direct Buyer C', quantity=10, unit='quintal', selling_price=2100, transport=400, loading=100, handling=100),
    ]

    result = net_realisation(options)

    assert result['best_option'] == 'Direct Buyer C'
    direct = next(option for option in result['options'] if option['name'] == 'Direct Buyer C')
    assert direct['gross_revenue'] == 21000
    assert direct['total_expenses'] == 600


def test_wastage_does_not_double_count_expense():
    option = NetOption(name='Mandi', quantity=10, selling_price=2000, wastage_percent=10, transport=100)

    result = net_realisation([option])

    assert result['options'][0]['gross_revenue'] == 18000
    assert result['options'][0]['total_expenses'] == 100
