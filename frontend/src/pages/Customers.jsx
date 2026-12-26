// This page is the customer section's heading and tab container.
// CustomersTab loads customer data and owns its forms and API requests.
import CustomersTab from '../components/customers/CustomersTab';

// Render the customer list supplied by CustomersTab; this page has no local state.
export default function Customers() {
  return (
    <div>
      <h1>Customers</h1>
      <CustomersTab />
    </div>
  );
}