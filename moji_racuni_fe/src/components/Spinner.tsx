type SpinnerProps = {
  small?: boolean;
};

const Spinner = ({ small = false }: SpinnerProps) => (
  <div className={small ? "spinner spinner--sm" : "spinner"}>
    <div></div>
    <div></div>
    <div></div>
    <div></div>
  </div>
);

export default Spinner;
